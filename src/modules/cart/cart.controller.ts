import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
  UseGuards,
  Request,
  UseInterceptors,
  ClassSerializerInterceptor,
} from '@nestjs/common';
import { CartService } from './cart.service';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TransformInterceptor } from '../../common/interceptors/transform.interceptor';

@Controller('cart')
@UseInterceptors(TransformInterceptor, ClassSerializerInterceptor)
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  async getCart(@Request() req) {
    const cart = await this.cartService.getOrCreateCart(req.user.id);
    return { data: cart };
  }

  @Post('add')
  async addToCart(@Request() req, @Body() addToCartDto: AddToCartDto) {
    const cart = await this.cartService.addToCart(req.user.id, addToCartDto);
    return { data: cart, message: 'Item added to cart successfully' };
  }

  @Put('item/:itemId')
  async updateCartItem(
    @Request() req,
    @Param('itemId') itemId: string,
    @Body() updateCartItemDto: UpdateCartItemDto,
  ) {
    const cart = await this.cartService.updateCartItem(
      req.user.id,
      itemId,
      updateCartItemDto,
    );
    return { data: cart, message: 'Cart item updated successfully' };
  }

  @Delete('item/:itemId')
  async removeFromCart(@Request() req, @Param('itemId') itemId: string) {
    const cart = await this.cartService.removeFromCart(req.user.id, itemId);
    return { data: cart, message: 'Item removed from cart successfully' };
  }

  @Delete('clear')
  async clearCart(@Request() req) {
    const cart = await this.cartService.clearCart(req.user.id);
    return { data: cart, message: 'Cart cleared successfully' };
  }
}