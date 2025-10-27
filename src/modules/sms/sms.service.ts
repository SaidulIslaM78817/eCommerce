import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  async sendVerificationCode(phoneNumber: string, code: string): Promise<void> {
    // In development, just log the verification code
    this.logger.log(`📱 PHONE VERIFICATION CODE for ${phoneNumber}: ${code}`);
    this.logger.log(`⏰ This code will expire in 10 minutes`);
    this.logger.log(`🔐 Use this code in your verify-phone API call`);
  }

  isSmsEnabled(): boolean {
    return false; // Always false since we're not using real SMS
  }

  getServiceStatus(): { enabled: boolean; provider: string } {
    return {
      enabled: false,
      provider: 'console-log'
    };
  }
}