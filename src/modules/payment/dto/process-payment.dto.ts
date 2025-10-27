import { IsString, IsOptional, IsEnum } from 'class-validator';
import { PaymentStatus } from '../entities/payment.entity';

export class ProcessPaymentDto {
  @IsString()
  paymentIntentId: string;

  @IsString()
  @IsOptional()
  paymentMethod?: string;
}