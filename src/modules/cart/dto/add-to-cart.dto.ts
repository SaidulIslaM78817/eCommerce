import { IsString, IsNumber, Min, IsOptional } from 'class-validator';

export class AddToCartDto {
  @IsString()
  productId: string;

  @IsString()
  @IsOptional()
  subProductId?: string;

  @IsNumber()
  @Min(1)
  quantity: number;
}