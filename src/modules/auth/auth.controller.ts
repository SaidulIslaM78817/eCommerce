import { 
  Controller, 
  Post, 
  Body, 
  UseGuards, 
  Request, 
  Get, 
  UseInterceptors,
  ClassSerializerInterceptor 
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { PhoneVerificationService } from './phone-verification.service';
import { LocalAuthGuard } from '../../common/guards/local-auth.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { VerifyPhoneDto, ResendVerificationDto } from './dto/phone-verification.dto';
import { TransformInterceptor } from '../../common/interceptors/transform.interceptor';
import { Public } from '../../common/decorators/public.decorator';

@Controller('auth')
@UseInterceptors(TransformInterceptor, ClassSerializerInterceptor)
export class AuthController {
  constructor(
    private authService: AuthService,
    private phoneVerificationService: PhoneVerificationService,
  ) {}

  @Public()
  @UseGuards(LocalAuthGuard)
  @Post('login')
  async login(@Request() req, @Body() loginDto: LoginDto) {
    const result = await this.authService.login(loginDto);
    return { data: result, message: 'Login successful' };
  }

  @Public()
  @Post('register')
  async register(@Body() registerDto: RegisterDto) {
    const result = await this.authService.register(registerDto);
    return { data: result, message: 'Registration successful. Please verify your phone number.' };
  }

  @Public()
  @Post('verify-phone')
  async verifyPhone(@Body() verifyPhoneDto: VerifyPhoneDto) {
    const user = await this.phoneVerificationService.verifyPhone(verifyPhoneDto);
    return { data: user, message: 'Phone number verified successfully' };
  }

  @Public()
  @Post('resend-verification')
  async resendVerification(@Body() resendVerificationDto: ResendVerificationDto) {
    const result = await this.phoneVerificationService.resendVerificationCode(resendVerificationDto);
    return { data: result, message: result.message };
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@Request() req) {
    const user = await this.authService.getProfile(req.user.id);
    return { data: user };
  }

  @Public()
  @Get('sms-status')
  async getSmsStatus() {
    const status = this.phoneVerificationService.getSmsServiceStatus();
    return { 
      data: status, 
      message: status.enabled ? 
        'SMS service is enabled and working' : 
        'SMS service is disabled. Verification codes will be logged to console.' 
    };
  }
}