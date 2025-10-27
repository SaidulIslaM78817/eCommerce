import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  UseGuards,
  Request,
  Query,
  UseInterceptors,
  ClassSerializerInterceptor,
  ParseIntPipe,
  DefaultValuePipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { PaymentService } from './payment.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { RefundPaymentDto } from './dto/refund-payment.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/constants';
import { TransformInterceptor } from '../../common/interceptors/transform.interceptor';
import { Public } from '../../common/decorators/public.decorator';
import { PaymentStatus } from './entities/payment.entity';

@Controller('payments')
@UseInterceptors(TransformInterceptor, ClassSerializerInterceptor)
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  async createPayment(@Request() req, @Body() dto: CreatePaymentDto) {
    const payment = await this.paymentService.createPayment(dto, req.user.id);
    return { data: payment, message: 'Payment initiated successfully' };
  }

  @Post('stripe/intent')
  @UseGuards(JwtAuthGuard)
  async createStripePaymentIntent(@Body() body: { amount: number; currency?: string }) {
    const intent = await this.paymentService.createStripePaymentIntent(
      body.amount,
      body.currency,
    );
    return { data: intent, message: 'Payment intent created successfully' };
  }

  @Post('webhook/stripe')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handleStripeWebhook(@Body() payload: any, @Query('signature') signature: string) {
    await this.paymentService.handleWebhook(payload, signature);
    return { message: 'Webhook processed successfully' };
  }

  @Put(':id/confirm-bank-transfer')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async confirmBankTransfer(@Param('id') id: string) {
    const payment = await this.paymentService.confirmBankTransfer(id);
    return { data: payment, message: 'Bank transfer confirmed successfully' };
  }

  @Put(':id/refund')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async refundPayment(@Param('id') id: string, @Body() dto: RefundPaymentDto) {
    const payment = await this.paymentService.refundPayment(id, dto);
    return { data: payment, message: 'Payment refunded successfully' };
  }

  @Get('my-payments')
  @UseGuards(JwtAuthGuard)
  async getMyPayments(
    @Request() req,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit = 10,
  ) {
    const result = await this.paymentService.getUserPayments(req.user.id, page, limit);
    return {
      data: result.payments,
      meta: {
        page,
        limit,
        total: result.total,
        totalPages: Math.ceil(result.total / limit),
      },
    };
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async getAllPayments(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit = 10,
    @Query('status') status?: PaymentStatus,
  ) {
    const result = await this.paymentService.getAllPayments(page, limit, status);
    return {
      data: result.payments,
      meta: {
        page,
        limit,
        total: result.total,
        totalPages: Math.ceil(result.total / limit),
      },
    };
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getPayment(@Param('id') id: string, @Request() req) {
    const userId = req.user.role === UserRole.ADMIN ? undefined : req.user.id;
    const payment = await this.paymentService.getPayment(id, userId);
    return { data: payment };
  }

  @Get('stats/summary')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async getPaymentStats() {
    const stats = await this.paymentService.getPaymentStats();
    return { data: stats };
  }
}