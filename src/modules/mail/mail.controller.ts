import {
  Controller,
  Get,
  Query,
  UseGuards,
  UseInterceptors,
  ClassSerializerInterceptor,
  ParseIntPipe,
  DefaultValuePipe,
  Post,
} from '@nestjs/common';
import { MailService } from './mail.service';
import { JwtAuthGuard } from '../../common//guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/constants';
import { TransformInterceptor } from '../../common/interceptors/transform.interceptor';
import { EmailType, EmailStatus } from './entities/email-log.entity';

@Controller('mail')
@UseInterceptors(TransformInterceptor, ClassSerializerInterceptor)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class MailController {
  constructor(private readonly mailService: MailService) {}

  @Get('logs')
  async getEmailLogs(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number = 1,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number = 10,
    @Query('type') type?: EmailType,
    @Query('status') status?: EmailStatus,
  ) {
    const result = await this.mailService.getEmailLogs(page, limit, type, status);
    return {
      data: result.logs,
      meta: {
        page,
        limit,
        total: result.total,
        totalPages: Math.ceil(result.total / limit),
      },
    };
  }

  @Post('retry-failed')
  async retryFailedEmails() {
    const result = await this.mailService.retryFailedEmails();
    return {
      message: `Retried ${result.success} failed emails, ${result.failed} failed to retry`,
      data: result,
    };
  }

  @Get('stats')
  async getEmailStats() {
    const stats = await this.mailService.getEmailStats();
    return { data: stats };
  }

  @Post('test')
  async sendTestEmail() {
    // This would send a test email - implement as needed
    return { message: 'Test email functionality would be implemented here' };
  }
}