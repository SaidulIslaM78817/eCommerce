import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Environment } from './configuration.validate';

@Injectable()
export class AppConfigService {
  constructor(private configService: ConfigService) {}

  get isDevelopment(): boolean {
    return this.nodeEnv === Environment.Development;
  }

  get isProduction(): boolean {
    return this.nodeEnv === Environment.Production;
  }

  get nodeEnv(): Environment {
    return this.configService.get<Environment>('NODE_ENV') || Environment.Development;
  }

  get port(): number {
    return this.configService.get<number>('PORT') || 3000;
  }

  get database() {
    return {
      host: this.configService.get<string>('DB_HOST'),
      port: this.configService.get<number>('DB_PORT'),
      username: this.configService.get<string>('DB_USERNAME'),
      password: this.configService.get<string>('DB_PASSWORD'),
      name: this.configService.get<string>('DB_NAME'),
    };
  }

  get jwt() {
    return {
      secret: this.configService.get<string>('JWT_SECRET'),
      expiresIn: this.configService.get<string>('JWT_EXPIRES_IN'),
    };
  }

  get smtp() {
    return {
      host: this.configService.get<string>('SMTP_HOST'),
      port: this.configService.get<number>('SMTP_PORT'),
      user: this.configService.get<string>('SMTP_USER'),
      pass: this.configService.get<string>('SMTP_PASS'),
      from: this.configService.get<string>('SMTP_FROM'),
    };
  }

  get stripe() {
    return {
      secretKey: this.configService.get<string>('STRIPE_SECRET_KEY'),
      publishableKey: this.configService.get<string>('STRIPE_PUBLISHABLE_KEY'),
      webhookSecret: this.configService.get<string>('STRIPE_WEBHOOK_SECRET'),
    };
  }

  get twilio() {
    return {
      accountSid: this.configService.get<string>('TWILIO_ACCOUNT_SID'),
      authToken: this.configService.get<string>('TWILIO_AUTH_TOKEN'),
      phoneNumber: this.configService.get<string>('TWILIO_PHONE_NUMBER'),
    };
  }
}