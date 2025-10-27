import { IsEmail, IsString, MinLength, IsEnum, IsOptional, Matches, IsPhoneNumber } from 'class-validator';
import { UserRole } from '../../../common/constants';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Password must contain at least one uppercase letter, one lowercase letter, and one number',
  })
  password: string;

  @IsString()
  @MinLength(2)
  firstName: string;

  @IsString()
  @MinLength(2)
  lastName: string;

  @IsString()
  @Matches(/^\+?[1-9]\d{1,14}$/, {
    message: 'phoneNumber must be a valid international phone number'
  })
  phoneNumber: string;


  @IsEnum(UserRole)
  @IsOptional()
  role?: UserRole;
}