import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import * as handlebars from 'handlebars';
import * as fs from 'fs/promises';
import * as path from 'path';
import { EmailLog, EmailStatus, EmailType } from './entities/email-log.entity';
import { LessThan } from "typeorm";

export interface EmailOptions {
  to: string;
  subject: string;
  template: string;
  context: Record<string, any>;
  type: EmailType;
  referenceId?: string;
}

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter;
  private templateCache = new Map<string, HandlebarsTemplateDelegate>();
  private isTransporterReady = false;

  constructor(
    @InjectRepository(EmailLog)
    private emailLogRepository: Repository<EmailLog>,
    private configService: ConfigService,
  ) {}

  async onModuleInit() {
    await this.initializeTransporter();
  }

  private async initializeTransporter() {
    try {
      const smtpConfig = {
        host: this.configService.get<string>('SMTP_HOST'),
        port: parseInt(this.configService.get<string>('SMTP_PORT') || '587'),
        secure: this.configService.get<string>('SMTP_SECURE') === 'true',
        auth: {
          user: this.configService.get<string>('SMTP_USER'),
          pass: this.configService.get<string>('SMTP_PASS'),
        },
      };

      // For development, use ethereal.email if no SMTP config provided
      if (this.configService.get<string>('NODE_ENV') === 'development' && 
          !this.configService.get<string>('SMTP_USER')) {
        const testAccount = await nodemailer.createTestAccount();
        smtpConfig.host = 'smtp.ethereal.email';
        smtpConfig.port = 587;
        smtpConfig.secure = false;
        smtpConfig.auth = {
          user: testAccount.user,
          pass: testAccount.pass,
        };
        
        this.logger.log(`Ethereal Email created: ${testAccount.user}`);
        this.logger.log(`Ethereal Password: ${testAccount.pass}`);
      }

      this.transporter = nodemailer.createTransport(smtpConfig);

      // Verify connection configuration
      await this.transporter.verify();
      this.isTransporterReady = true;
      this.logger.log('Mail transporter initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize mail transporter', error);
      this.isTransporterReady = false;
    }
  }

  private async getTemplate(templateName: string): Promise<HandlebarsTemplateDelegate> {
    if (this.templateCache.has(templateName)) {
      return this.templateCache.get(templateName)!;
    }

    try {
      const templatePath = path.join(
        __dirname,
        'templates',
        `${templateName}.hbs`,
      );
      const templateContent = await fs.readFile(templatePath, 'utf-8');
      const template = handlebars.compile(templateContent);
      this.templateCache.set(templateName, template);
      return template;
    } catch (error) {
      this.logger.error(`Failed to load template: ${templateName}`, error);
      throw new Error(`Template ${templateName} not found`);
    }
  }

  async sendEmail(options: EmailOptions): Promise<boolean> {
    if (!this.isTransporterReady) {
      this.logger.warn('Mail transporter not ready, skipping email send');
      return false;
    }

    const emailLog = this.emailLogRepository.create({
      to: options.to,
      subject: options.subject,
      type: options.type,
      referenceId: options.referenceId,
      status: EmailStatus.PENDING,
    });

    try {
      const template = await this.getTemplate(options.template);
      const html = template({
        ...options.context,
        currentYear: new Date().getFullYear(),
        storeUrl: this.configService.get<string>('APP_URL') || 'http://localhost:3000',
      });

      emailLog.body = html;
      await this.emailLogRepository.save(emailLog);

      const mailOptions = {
        from: this.configService.get<string>('SMTP_FROM') || 'noreply@example.com',
        to: options.to,
        subject: options.subject,
        html: html,
      };

      const info = await this.transporter.sendMail(mailOptions);
      
      emailLog.status = EmailStatus.SENT;
      emailLog.sentAt = new Date();
      await this.emailLogRepository.save(emailLog);

      this.logger.log(`Email sent successfully to ${options.to}. Message ID: ${info.messageId}`);
      
      if (this.configService.get<string>('NODE_ENV') === 'development') {
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          this.logger.log(`Preview URL: ${previewUrl}`);
        }
      }

      return true;
    } catch (error) {
      this.logger.error(`Failed to send email to ${options.to}`, error);
      
      emailLog.status = EmailStatus.FAILED;
      emailLog.error = error.message;
      emailLog.retryCount += 1;
      await this.emailLogRepository.save(emailLog);

      return false;
    }
  }

  async sendWelcomeEmail(user: { email: string; firstName: string; lastName: string }): Promise<boolean> {
    return this.sendEmail({
      to: user.email,
      subject: 'Welcome to Our E-Commerce Store!',
      template: 'welcome',
      type: EmailType.WELCOME,
      context: {
        name: `${user.firstName} ${user.lastName}`,
      },
    });
  }

  async sendOrderConfirmation(
    order: {
      id: string;
      orderNumber: string;
      total: number;
      createdAt: Date;
      status: string;
      shippingAddress: string;
      billingAddress: string;
    },
    customer: { email: string; firstName: string; lastName: string },
    items: Array<{ name: string; quantity: number; price: number; total: number }>,
  ): Promise<boolean> {
    return this.sendEmail({
      to: customer.email,
      subject: `Order Confirmation - #${order.orderNumber}`,
      template: 'order-confirmation',
      type: EmailType.ORDER_CONFIRMATION,
      referenceId: order.id,
      context: {
        customerName: `${customer.firstName} ${customer.lastName}`,
        orderNumber: order.orderNumber,
        orderDate: order.createdAt.toLocaleDateString(),
        orderStatus: this.formatOrderStatus(order.status),
        orderTotal: order.total.toFixed(2),
        shippingAddress: order.shippingAddress || 'Not specified',
        billingAddress: order.billingAddress || 'Not specified',
        items: items.map(item => ({
          ...item,
          price: item.price.toFixed(2),
          total: item.total.toFixed(2),
        })),
      },
    });
  }

  async sendPasswordResetEmail(user: { email: string; firstName: string }, resetToken: string): Promise<boolean> {
    const resetUrl = `${this.configService.get<string>('APP_URL')}/reset-password?token=${resetToken}`;
    
    return this.sendEmail({
      to: user.email,
      subject: 'Password Reset Request',
      template: 'password-reset',
      type: EmailType.PASSWORD_RESET,
      context: {
        name: user.firstName,
        resetUrl: resetUrl,
      },
    });
  }

  async sendOrderShippedEmail(
    order: { orderNumber: string; shippingAddress: string },
    customer: { email: string; firstName: string; lastName: string },
    trackingNumber?: string,
  ): Promise<boolean> {
    return this.sendEmail({
      to: customer.email,
      subject: `Your Order #${order.orderNumber} Has Shipped!`,
      template: 'order-shipped',
      type: EmailType.ORDER_SHIPPED,
      referenceId: order.orderNumber,
      context: {
        customerName: `${customer.firstName} ${customer.lastName}`,
        orderNumber: order.orderNumber,
        shippingAddress: order.shippingAddress,
        trackingNumber: trackingNumber || 'Not available yet',
      },
    });
  }

  private formatOrderStatus(status: string): string {
    const statusMap: { [key: string]: string } = {
      'pending': 'Pending',
      'confirmed': 'Confirmed',
      'processing': 'Processing',
      'shipped': 'Shipped',
      'delivered': 'Delivered',
      'cancelled': 'Cancelled',
    };
    return statusMap[status] || status;
  }

  async getEmailLogs(
    page: number = 1,
    limit: number = 10,
    type?: EmailType,
    status?: EmailStatus,
  ): Promise<{ logs: EmailLog[]; total: number }> {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (type) where.type = type;
    if (status) where.status = status;

    const [logs, total] = await this.emailLogRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return { logs, total };
  }

  async retryFailedEmails(): Promise<{ success: number; failed: number }> {
    const failedEmails = await this.emailLogRepository.find({
      where: {
        status: EmailStatus.FAILED,
        retryCount: LessThan(3),
      },
    });

    let success = 0;
    let failed = 0;

    for (const emailLog of failedEmails) {
      try {
        emailLog.status = EmailStatus.PENDING;
        emailLog.retryCount += 1;
        await this.emailLogRepository.save(emailLog);
        success++;
      } catch (error) {
        this.logger.error(`Failed to retry email ${emailLog.id}`, error);
        failed++;
      }
    }

    return { success, failed };
  }

  async getEmailStats(): Promise<{ total: number; sent: number; failed: number; pending: number }> {
    const [total, sent, failed, pending] = await Promise.all([
      this.emailLogRepository.count(),
      this.emailLogRepository.count({ where: { status: EmailStatus.SENT } }),
      this.emailLogRepository.count({ where: { status: EmailStatus.FAILED } }),
      this.emailLogRepository.count({ where: { status: EmailStatus.PENDING } }),
    ]);

    return { total, sent, failed, pending };
  }
}