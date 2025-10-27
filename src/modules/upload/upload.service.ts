import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import { join, extname } from 'path';
import { FileUpload } from './entities/file-upload.entity';
import { CreateFileUploadDto } from './dto/create-file-upload.dto';

type SavePayload = {
  buffer: Buffer;
  originalName: string;
  mimetype: string;
  size: number;
  category: string;
  productId?: string;
  userId?: string;
};

@Injectable()
export class UploadService {
  constructor(
    @InjectRepository(FileUpload)
    private fileUploadRepository: Repository<FileUpload>,
  ) {}

  async saveToDiskAndRecord(payload: SavePayload): Promise<FileUpload> {
    const dest = this.getUploadPath(payload.category);
    const filename = this.generateFilename(payload.originalName);
    const fullPath = join(dest, filename);

    writeFileSync(fullPath, payload.buffer);

    const fileDto: CreateFileUploadDto = {
      filename,
      originalName: payload.originalName,
      mimetype: payload.mimetype,
      size: payload.size,
      path: fullPath,
      destination: dest,
      url: `/api/upload/file/${filename}`,
      category: payload.category as any,
      productId: payload.productId,
      userId: payload.userId,
    };

    return this.createFileRecord(fileDto);
  }

  async createFileRecord(createFileUploadDto: CreateFileUploadDto): Promise<FileUpload> {
    const fileRecord = this.fileUploadRepository.create(createFileUploadDto);
    return this.fileUploadRepository.save(fileRecord);
  }

  async findAll(): Promise<FileUpload[]> {
    return this.fileUploadRepository.find({
      where: { isActive: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<FileUpload> {
    const file = await this.fileUploadRepository.findOne({
      where: { id, isActive: true },
    });
    if (!file) throw new NotFoundException('File not found');
    return file;
  }

  async findByCategory(category: string): Promise<FileUpload[]> {
    const validCategories = ['product', 'user', 'general'];
    if (!validCategories.includes(category)) {
      throw new BadRequestException(`Invalid category: ${category}`);
    }
    const whereClause: FindOptionsWhere<FileUpload> = {
      category: category as any,
      isActive: true,
    };
    return this.fileUploadRepository.find({
      where: whereClause,
      order: { createdAt: 'DESC' },
    });
  }

  async remove(id: string): Promise<void> {
    const file = await this.findOne(id);
    if (existsSync(file.path)) {
      unlinkSync(file.path);
    }
    await this.fileUploadRepository.update(id, { isActive: false });
  }

  async getFileStream(id: string) {
    const file = await this.findOne(id);
    if (!existsSync(file.path)) {
      throw new NotFoundException('File not found on server');
    }
    return {
      stream: createReadStream(file.path),
      file,
    };
  }

  validateFile(file: Express.Multer.File): void {
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      throw new BadRequestException('File size too large. Maximum size is 10MB.');
    }

    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('File type not allowed');
    }
  }

  generateFilename(originalName: string): string {
    const ts = Date.now();
    const rnd = Math.random().toString(36).substring(2, 10);
    const ext = extname(originalName) || '';
    return `${ts}-${rnd}${ext}`;
  }

  getUploadPath(category: string): string {
    const safe = ['product', 'user', 'general'].includes(category)
      ? category
      : 'general';
    const basePath = join(process.cwd(), 'uploads');
    const categoryPath = join(basePath, safe);
    if (!existsSync(categoryPath)) {
      mkdirSync(categoryPath, { recursive: true });
    }
    return categoryPath;
  }

  async cleanupOrphanedFiles(): Promise<number> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const orphanedFiles = await this.fileUploadRepository
      .createQueryBuilder('file')
      .where('file.isActive = :isActive', { isActive: true })
      .andWhere('file.createdAt < :date', { date: thirtyDaysAgo })
      .andWhere('file.productId IS NULL')
      .andWhere('file.userId IS NULL')
      .getMany();

    let deleted = 0;
    for (const f of orphanedFiles) {
      if (existsSync(f.path)) {
        unlinkSync(f.path);
      }
      await this.fileUploadRepository.delete(f.id);
      deleted++;
    }
    return deleted;
  }
}