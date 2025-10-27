import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Res,
  Query,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { UploadService } from './upload.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/constants';
import { Public } from '../../common/decorators/public.decorator';

@Controller('upload')
@UseGuards(JwtAuthGuard)
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post('file')
  @Roles(UserRole.ADMIN, UserRole.VENDOR)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Query('category') category: string = 'general',
    @Query('productId') productId?: string,
    @Query('userId') userId?: string,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    this.uploadService.validateFile(file);
    const saved = await this.uploadService.saveToDiskAndRecord({
      buffer: file.buffer,
      originalName: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
      category,
      productId,
      userId,
    });

    return {
      message: 'File uploaded successfully',
      data: saved,
    };
  }

  @Public()
  @Get('file/:id')
  async getFile(@Param('id') id: string, @Res() res: Response) {
    const { stream, file } = await this.uploadService.getFileStream(id);
    res.set({
      'Content-Type': file.mimetype,
      'Content-Disposition': `inline; filename="${file.originalName}"`,
      'Content-Length': file.size,
    });
    stream.pipe(res);
  }

  @Public()
  @Get('file/download/:id')
  async downloadFile(@Param('id') id: string, @Res() res: Response) {
    const { stream, file } = await this.uploadService.getFileStream(id);
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${file.originalName}"`,
      'Content-Length': file.size,
    });
    stream.pipe(res);
  }

  @Get('files')
  @Roles(UserRole.ADMIN)
  async getAllFiles() {
    return this.uploadService.findAll();
  }

  @Get('files/category/:category')
  @Roles(UserRole.ADMIN, UserRole.VENDOR)
  async getFilesByCategory(@Param('category') category: string) {
    return this.uploadService.findByCategory(category);
  }

  @Delete('file/:id')
  @Roles(UserRole.ADMIN)
  async deleteFile(@Param('id') id: string) {
    await this.uploadService.remove(id);
    return { message: 'File deleted successfully' };
  }

  @Post('cleanup')
  @Roles(UserRole.ADMIN)
  async cleanupOrphanedFiles() {
    const deletedCount = await this.uploadService.cleanupOrphanedFiles();
    return {
      message: 'Cleanup completed',
      deletedCount,
    };
  }
}