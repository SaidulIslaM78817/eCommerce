import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  FindOptionsWhere,
} from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { Payment, PaymentMethod, PaymentStatus } from './entities/payment.entity';
import { OrderService } from '../order/order.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { RefundPaymentDto } from './dto/refund-payment.dto';

type Paginated<T> = { payments: T[]; total: number };

@Injectable()
export class PaymentService implements OnModuleInit {
  private readonly logger = new Logger(PaymentService.name);
  private stripe?: Stripe;
  private isStripeEnabled = false;

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    private readonly orderService: OrderService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    if (key && key.startsWith('sk_')) {
      this.stripe = new Stripe(key, { apiVersion: '2025-09-30.clover' });
      this.isStripeEnabled = true;
      this.logger.log('Stripe initialized');
    } else {
      this.logger.warn('Stripe not configured; card payments disabled');
    }
  }

  private generatePaymentId(): string {
    return `PAY-${Date.now()}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  }

  private async findOneOrThrow(where: FindOptionsWhere<Payment>): Promise<Payment> {
    const found = await this.paymentRepository.findOne({
      where,
      relations: ['order', 'user'],
    });
    if (!found) throw new NotFoundException('Payment not found');
    return found;
  }

  private async applyPatch(id: string, patch: Partial<Payment>): Promise<void> {
    await this.paymentRepository.update(
      id,
      patch as QueryDeepPartialEntity<Payment>,
    );
  }

  async createPayment(dto: CreatePaymentDto, userId: string): Promise<Payment> {
    const order = await this.orderService.findOne(dto.orderId, userId);
    if (order.status !== 'pending') {
      throw new BadRequestException('Order is not in a payable state');
    }

    const existing = await this.paymentRepository.findOne({ where: { orderId: dto.orderId } });
    if (existing) {
      if (existing.status === PaymentStatus.COMPLETED) {
        throw new BadRequestException('Payment already completed for this order');
      }
      if (existing.status === PaymentStatus.PROCESSING) {
        throw new BadRequestException('Payment is already being processed for this order');
      }
    }

    const payment = this.paymentRepository.create({
      paymentId: this.generatePaymentId(),
      amount: order.total,
      currency: this.config.get<string>('DEFAULT_CURRENCY') || 'USD',
      method: dto.method,
      status: PaymentStatus.PENDING,
      userId,
      orderId: dto.orderId,
      billingAddress: dto.billingAddress,
      billingCity: dto.billingCity,
      billingState: dto.billingState,
      billingZip: dto.billingZip,
      billingCountry: dto.billingCountry,
      gateway:
        dto.method === PaymentMethod.CREDIT_CARD ||
        dto.method === PaymentMethod.DEBIT_CARD ||
        dto.method === PaymentMethod.STRIPE
          ? 'stripe'
          : dto.method === PaymentMethod.PAYPAL
          ? 'paypal'
          : dto.method === PaymentMethod.BANK_TRANSFER
          ? 'bank'
          : 'manual',
    });

    const saved = await this.paymentRepository.save(payment);

    try {
      switch (dto.method) {
        case PaymentMethod.CREDIT_CARD:
        case PaymentMethod.DEBIT_CARD:
        case PaymentMethod.STRIPE:
          await this.processStripePayment(saved, dto);
          break;
        case PaymentMethod.PAYPAL:
          await this.processPaypalPayment(saved);
          break;
        case PaymentMethod.CASH_ON_DELIVERY:
          await this.processCashOnDelivery(saved);
          break;
        case PaymentMethod.BANK_TRANSFER:
          await this.processBankTransfer(saved);
          break;
      }
      return this.findOneOrThrow({ id: saved.id });
    } catch (error: any) {
      await this.applyPatch(saved.id, {
        status: PaymentStatus.FAILED,
        failureReason: String(error?.message ?? error),
      });
      this.logger.error(`Payment failed for order ${dto.orderId}: ${error?.message ?? error}`);
      throw new BadRequestException(`Payment failed: ${error?.message ?? 'unknown error'}`);
    }
  }

  private async processStripePayment(payment: Payment, dto: CreatePaymentDto): Promise<void> {
    if (!this.isStripeEnabled || !this.stripe) {
      throw new Error('Stripe payments are not enabled. Check configuration.');
    }

    const pi = await this.stripe.paymentIntents.create({
      amount: Math.round(Number(payment.amount) * 100),
      currency: payment.currency.toLowerCase(),
      payment_method: dto.paymentMethodId,
      confirm: true,
      return_url: `${this.config.get<string>('APP_URL')}/payment/return`,
      metadata: {
        paymentId: payment.paymentId,
        orderId: payment.orderId,
        userId: payment.userId,
      },
      description: `Payment for order ${payment.orderId}`,
    });

    const patch: Partial<Payment> = {
      paymentId: pi.id,
      gatewayResponse: pi,
      status: pi.status === 'succeeded' ? PaymentStatus.COMPLETED : PaymentStatus.PROCESSING,
    };

    await this.applyPatch(payment.id, patch);

    if (pi.status === 'succeeded') {
      await this.handleSuccessfulPayment(payment);
    }
  }

  private async processPaypalPayment(payment: Payment): Promise<void> {
    this.logger.log(`Simulating PayPal payment for order ${payment.orderId}`);
    await new Promise((r) => setTimeout(r, 1000));
    await this.applyPatch(payment.id, {
      status: PaymentStatus.COMPLETED,
      completedAt: new Date(),
      gatewayResponse: { message: 'PayPal payment simulated' },
    });
    await this.handleSuccessfulPayment(payment);
  }

  private async processCashOnDelivery(payment: Payment): Promise<void> {
    await this.applyPatch(payment.id, {
      status: PaymentStatus.COMPLETED,
      completedAt: new Date(),
      gatewayResponse: { message: 'Cash on delivery' },
    });
    await this.handleSuccessfulPayment(payment);
  }

  private async processBankTransfer(payment: Payment): Promise<void> {
    await this.applyPatch(payment.id, {
      status: PaymentStatus.PENDING,
      gatewayResponse: { message: 'Awaiting bank transfer' },
    });
    this.logger.log(`Bank transfer created for order ${payment.orderId}`);
  }

  private async handleSuccessfulPayment(payment: Payment): Promise<void> {
    await this.orderService.updateStatus(payment.orderId, { status: 'confirmed' as any });
    await this.applyPatch(payment.id, { completedAt: new Date() });
    this.logger.log(`Payment completed for order ${payment.orderId}`);
  }

  async confirmBankTransfer(paymentId: string): Promise<Payment> {
    const payment = await this.findOneOrThrow({
      id: paymentId,
      method: PaymentMethod.BANK_TRANSFER,
    });

    if (payment.status !== PaymentStatus.PENDING) {
      throw new BadRequestException('Payment is not pending');
    }

    await this.applyPatch(payment.id, {
      status: PaymentStatus.COMPLETED,
      completedAt: new Date(),
    });
    await this.handleSuccessfulPayment(payment);

    return this.findOneOrThrow({ id: payment.id });
  }

  async createStripePaymentIntent(
    amount: number,
    currency = 'usd',
  ): Promise<{ clientSecret: string }> {
    if (!this.isStripeEnabled || !this.stripe) {
      throw new BadRequestException('Stripe payments are not enabled');
    }
    const pi = await this.stripe.paymentIntents.create({
      amount: Math.round(amount * 100),
      currency: currency.toLowerCase(),
      automatic_payment_methods: { enabled: true },
    });
    return { clientSecret: pi.client_secret! };
  }

  async getPayment(id: string, userId?: string): Promise<Payment> {
    const where: FindOptionsWhere<Payment> = { id };
    if (userId) (where as any).userId = userId;
    return this.findOneOrThrow(where);
  }

  async getUserPayments(userId: string, page = 1, limit = 10): Promise<Paginated<Payment>> {
    const [payments, total] = await this.paymentRepository.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: ['order'],
    });
    return { payments, total };
  }

  async getAllPayments(
    page = 1,
    limit = 10,
    status?: PaymentStatus,
  ): Promise<Paginated<Payment>> {
    const where: FindOptionsWhere<Payment> = {};
    if (status) (where as any).status = status;

    const [payments, total] = await this.paymentRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: ['order', 'user'],
    });
    return { payments, total };
  }

  async refundPayment(id: string, dto: RefundPaymentDto): Promise<Payment> {
    const payment = await this.findOneOrThrow({ id });

    if (payment.status !== PaymentStatus.COMPLETED) {
      throw new BadRequestException('Only completed payments can be refunded');
    }

    const amount = dto.amount ?? Number(payment.amount);

    if (payment.gateway === 'stripe' && this.isStripeEnabled && this.stripe) {
      const refund = await this.stripe.refunds.create({
        payment_intent: payment.paymentId,
        amount: Math.round(amount * 100),
      });
      await this.applyPatch(payment.id, {
        status: PaymentStatus.REFUNDED,
        refundAmount: amount,
        refundReason: dto.reason !== null ? dto.reason : undefined,
        gatewayResponse: {
          ...(payment.gatewayResponse ?? {}),
          refund,
        },
      });
    } else {
      await this.applyPatch(payment.id, {
        status: PaymentStatus.REFUNDED,
        refundAmount: amount,
        refundReason: dto.reason !== null ? dto.reason : undefined,
        gatewayResponse: { message: 'Payment refunded' },
      });
    }

    return this.findOneOrThrow({ id: payment.id });
  }

  async handleWebhook(payload: any, signature?: string): Promise<void> {
    if (!this.isStripeEnabled || !this.stripe) return;

    const type = payload?.type;
    const obj = payload?.data?.object;

    if (!type || !obj?.id) return;

    this.logger.log(`Stripe webhook received: ${type}`);

    if (type === 'payment_intent.succeeded') {
      const pmt = await this.paymentRepository.findOne({ where: { paymentId: obj.id } });
      if (pmt) {
        await this.applyPatch(pmt.id, {
          status: PaymentStatus.COMPLETED,
          completedAt: new Date(),
          gatewayResponse: obj,
        });
        await this.handleSuccessfulPayment(pmt);
      }
    }

    if (type === 'payment_intent.payment_failed') {
      const pmt = await this.paymentRepository.findOne({ where: { paymentId: obj.id } });
      if (pmt) {
        await this.applyPatch(pmt.id, {
          status: PaymentStatus.FAILED,
          failureReason: obj?.last_payment_error?.message ?? 'Payment failed',
          gatewayResponse: obj,
        });
      }
    }
  }

  async getPaymentStats(): Promise<{
    totalCount: number;
    totalAmount: number;
    byStatus: Record<PaymentStatus, number>;
    last30dAmount: number;
  }> {
    const [all, totalCount] = await this.paymentRepository.findAndCount();

    const byStatus = Object.values(PaymentStatus).reduce((acc, s) => {
      acc[s] = all.filter((p) => p.status === s).length;
      return acc;
    }, {} as Record<PaymentStatus, number>);

    const totalAmount = all.reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const since = new Date();
    since.setDate(since.getDate() - 30);
    const last30 = all.filter((p) => p.createdAt >= since);
    const last30dAmount = last30.reduce((s, p) => s + Number(p.amount || 0), 0);

    return { totalCount, totalAmount, byStatus, last30dAmount };
  }
}