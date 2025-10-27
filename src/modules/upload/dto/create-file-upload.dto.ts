import { IsString, IsOptional, IsNumber, IsPositive, IsIn } from 'class-validator';

export class CreateFileUploadDto {
  @IsString()
  filename: string;

  @IsString()
  originalName: string;

  @IsString()
  mimetype: string;

  @IsNumber()
  @IsPositive()
  size: number;

  @IsString()
  path: string;

  @IsString()
  destination: string;

  @IsString()
  @IsOptional()
  url?: string;

  @IsIn(['product', 'user', 'general'])
  category: 'product' | 'user' | 'general';

  @IsString()
  @IsOptional()
  productId?: string;

  @IsString()
  @IsOptional()
  userId?: string;
}