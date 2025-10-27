import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cart } from './entities/cart.entity';
import { CartItem } from './entities/cart-item.entity';
import { ProductService } from '../product/product.service';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(Cart)
    private cartRepository: Repository<Cart>,
    @InjectRepository(CartItem)
    private cartItemRepository: Repository<CartItem>,
    private productService: ProductService,
  ) {}

  async getOrCreateCart(userId: string): Promise<Cart> {
    let cart = await this.cartRepository.findOne({
      where: { userId },
      relations: ['items', 'items.product', 'items.subProduct'],
    });

    if (!cart) {
      cart = this.cartRepository.create({ userId, total: 0 });
      cart = await this.cartRepository.save(cart);
    }

    return cart;
  }

  async addToCart(userId: string, addToCartDto: AddToCartDto): Promise<Cart> {
    const cart = await this.getOrCreateCart(userId);
    const { productId, subProductId, quantity } = addToCartDto;

    // Verify product and stock
    const product = await this.productService.findOne(productId);
    if (product.stock < quantity) {
      throw new BadRequestException('Insufficient stock');
    }

    let price = product.price;
    let finalProductId = productId;
    let finalSubProductId = subProductId;

    if (subProductId) {
      const subProducts = await this.productService.findSubProducts(productId);
      const subProduct = subProducts.find(sp => sp.id === subProductId);
      
      if (!subProduct) {
        throw new NotFoundException('Sub-product not found');
      }
      if (subProduct.stock < quantity) {
        throw new BadRequestException('Insufficient sub-product stock');
      }
      
      price = subProduct.price;
      finalProductId = productId;
      finalSubProductId = subProductId;
    }

    // Check if item already exists in cart
    const existingItem = cart.items?.find(item =>
      item.productId === finalProductId && item.subProductId === finalSubProductId
    );

    if (existingItem) {
      existingItem.quantity += quantity;
      existingItem.price = price;
      await this.cartItemRepository.save(existingItem);
    } else {
      const newItem = this.cartItemRepository.create({
        cartId: cart.id,
        productId: finalProductId,
        subProductId: finalSubProductId,
        quantity,
        price,
      });
      await this.cartItemRepository.save(newItem);
    }

    await this.updateCartTotal(cart);
    return (await this.cartRepository.findOne({
      where: { id: cart.id },
      relations: ['items', 'items.product', 'items.subProduct'],
    }))!;
  }

  async updateCartItem(
    userId: string,
    itemId: string,
    updateCartItemDto: UpdateCartItemDto,
  ): Promise<Cart> {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.cartItemRepository.findOne({
      where: { id: itemId, cartId: cart.id },
    });

    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    if (updateCartItemDto.quantity === 0) {
      await this.cartItemRepository.delete(itemId);
    } else {
      item.quantity = updateCartItemDto.quantity;
      await this.cartItemRepository.save(item);
    }

    await this.updateCartTotal(cart);
    return await this.getOrCreateCart(userId);
  }

  async removeFromCart(userId: string, itemId: string): Promise<Cart> {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.cartItemRepository.findOne({
      where: { id: itemId, cartId: cart.id },
    });

    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    await this.cartItemRepository.delete(itemId);
    await this.updateCartTotal(cart);
    return await this.getOrCreateCart(userId);
  }

  async clearCart(userId: string): Promise<Cart> {
    const cart = await this.getOrCreateCart(userId);
    
    await this.cartItemRepository.delete({ cartId: cart.id });
    cart.total = 0;
    await this.cartRepository.save(cart);

    return await this.getOrCreateCart(userId);
  }

  private async updateCartTotal(cart: Cart): Promise<void> {
    const items = await this.cartItemRepository.find({
      where: { cartId: cart.id },
    });

    if (items.length === 0) {
      cart.total = 0;
    } else {
      const total = items.reduce((sum, item) => {
        return sum + (item.price * item.quantity);
      }, 0);

      cart.total = parseFloat(total.toFixed(2));
    }

    await this.cartRepository.save(cart);
  }
}