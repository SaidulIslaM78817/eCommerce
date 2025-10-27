import { IsString, IsPhoneNumber, MinLength, MaxLength } from 'class-validator';

export class VerifyPhoneDto {
  @IsPhoneNumber()
  phoneNumber: string;

  @IsString()
  @MinLength(6)
  @MaxLength(6)
  code: string;
}

export class ResendVerificationDto {
  @IsPhoneNumber()
  phoneNumber: string;
}