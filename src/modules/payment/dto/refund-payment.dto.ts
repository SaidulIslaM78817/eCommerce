import { IsNumber, IsOptional, Min, IsString } from 'class-validator';

export class RefundPaymentDto {
  @IsNumber()
  @Min(0)
  @IsOptional()
  amount?: number;

  @IsString()
  @IsOptional()
  reason?: string;
}