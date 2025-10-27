import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../user/entities/user.entity';
import { VerifyPhoneDto, ResendVerificationDto } from './dto/phone-verification.dto';
import { SmsService } from '../sms/sms.service';

@Injectable()
export class PhoneVerificationService {
  private readonly logger = new Logger(PhoneVerificationService.name);

  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private smsService: SmsService,
  ) {}

  async sendVerificationCode(phoneNumber: string): Promise<{ code: string; expiresAt: Date }> {
    const user = await this.userRepository.findOne({ where: { phoneNumber } });
    
    if (!user) {
      throw new NotFoundException('User with this phone number not found');
    }

    if (user.isPhoneVerified) {
      throw new BadRequestException('Phone number is already verified');
    }

    // Generate verification code
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    user.phoneVerificationCode = verificationCode;
    user.phoneVerificationExpires = expiresAt;
    await this.userRepository.save(user);

    // Send SMS with verification code
    await this.smsService.sendVerificationCode(phoneNumber, verificationCode);

    this.logger.log(`Verification code generated for ${phoneNumber}`);

    return {
      code: verificationCode,
      expiresAt
    };
  }

  async verifyPhone(verifyPhoneDto: VerifyPhoneDto): Promise<User> {
    const user = await this.userRepository.findOne({ 
      where: { phoneNumber: verifyPhoneDto.phoneNumber } 
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.isPhoneVerified) {
      throw new BadRequestException('Phone number is already verified');
    }

    if (!user.phoneVerificationCode || !user.phoneVerificationExpires) {
      throw new BadRequestException('No verification code found. Please request a new one.');
    }

    if (user.phoneVerificationExpires < new Date()) {
      throw new BadRequestException('Verification code has expired. Please request a new one.');
    }

    if (user.phoneVerificationCode !== verifyPhoneDto.code) {
      throw new BadRequestException('Invalid verification code');
    }

    user.markPhoneVerified();
    const savedUser = await this.userRepository.save(user);

    this.logger.log(`Phone number verified for user: ${user.email}`);

    return savedUser;
  }

  async resendVerificationCode(resendVerificationDto: ResendVerificationDto): Promise<{ message: string; code?: string }> {
    const result = await this.sendVerificationCode(resendVerificationDto.phoneNumber);
    
    const response: { message: string; code?: string } = {
      message: 'Verification code sent successfully'
    };

    // Only include the code in development for testing
    if (process.env.NODE_ENV === 'development') {
      response.code = result.code;
    }

    return response;
  }

  getSmsServiceStatus(): { enabled: boolean } {
    return {
      enabled: this.smsService.isSmsEnabled()
    };
  }
}