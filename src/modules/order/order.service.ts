import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order, OrderStatus } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { CartService } from '../cart/cart.service';
import { ProductService } from '../product/product.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';

@Injectable()
export class OrderService {
  constructor(
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private orderItemRepository: Repository<OrderItem>,
    private cartService: CartService,
    private productService: ProductService,
  ) {}

  private generateOrderNumber(): string {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `ORD-${timestamp}-${random}`;
  }

  async createOrder(userId: string, createOrderDto: CreateOrderDto): Promise<Order> {
    const cart = await this.cartService.getOrCreateCart(userId);

    if (!cart.items || cart.items.length === 0) {
      throw new BadRequestException('Cart is empty');
    }

    // Verify stock availability
    for (const item of cart.items) {
      if (item.subProductId) {
        const subProduct = await this.productService.findSubProduct(item.productId, item.subProductId);
        if (subProduct.stock < item.quantity) {
          throw new BadRequestException(`Insufficient stock for ${item.product.name}`);
        }
      } else {
        const product = await this.productService.findOne(item.productId);
        if (product.stock < item.quantity) {
          throw new BadRequestException(`Insufficient stock for ${product.name}`);
        }
      }
    }

    // Create order
    const order = this.orderRepository.create({
      orderNumber: this.generateOrderNumber(),
      total: cart.total,
      userId,
      ...createOrderDto,
    });

    const savedOrder = await this.orderRepository.save(order);

    // Create order items and update stock
    for (const cartItem of cart.items) {
      const orderItem = this.orderItemRepository.create({
        orderId: savedOrder.id,
        productId: cartItem.productId,
        subProductId: cartItem.subProductId,
        quantity: cartItem.quantity,
        price: cartItem.price,
        productName: cartItem.product.name,
      });

      await this.orderItemRepository.save(orderItem);

      // Update stock
      if (cartItem.subProductId) {
        await this.productService.updateStock(cartItem.productId, -cartItem.quantity);
      } else {
        await this.productService.updateStock(cartItem.productId, -cartItem.quantity);
      }
    }

    // Clear cart after successful order
    await this.cartService.clearCart(userId);

    return (await this.orderRepository.findOne({
      where: { id: savedOrder.id },
      relations: ['items', 'items.product'],
    }))!;
  }

  async findAll(
    userId?: string,
    page: number = 1,
    limit: number = 10,
  ): Promise<{ orders: Order[]; total: number }> {
    const skip = (page - 1) * limit;
    const where = userId ? { userId } : {};

    const [orders, total] = await this.orderRepository.findAndCount({
      where,
      relations: ['items', 'user'],
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return { orders, total };
  }

  async findOne(id: string, userId?: string): Promise<Order> {
    const where = userId ? { id, userId } : { id };
    
    const order = await this.orderRepository.findOne({
      where,
      relations: ['items', 'items.product', 'items.subProduct', 'user'],
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return order;
  }

  async updateStatus(
    id: string,
    updateOrderStatusDto: UpdateOrderStatusDto,
  ): Promise<Order> {
    const order = await this.findOne(id);
    order.status = updateOrderStatusDto.status;
    return await this.orderRepository.save(order);
  }

  async getUserOrders(userId: string, page: number = 1, limit: number = 10) {
    return this.findAll(userId, page, limit);
  }

  async cancelOrder(id: string, userId: string): Promise<Order> {
    const order = await this.findOne(id, userId);

    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException('Only pending orders can be cancelled');
    }

    order.status = OrderStatus.CANCELLED;

    // Restore stock
    for (const item of order.items) {
      await this.productService.updateStock(item.productId, item.quantity);
    }

    return await this.orderRepository.save(order);
  }
}