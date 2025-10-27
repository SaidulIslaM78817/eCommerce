import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('file_uploads')
export class FileUpload {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  filename: string;

  @Column()
  originalName: string;

  @Column()
  mimetype: string;

  @Column()
  size: number;

  @Column()
  path: string;

  @Column()
  destination: string;

  @Column({ nullable: true })
  url: string;

  @Column({
    type: 'enum',
    enum: ['product', 'user', 'general'],
    default: 'general',
  })
  category: 'product' | 'user' | 'general';

  @Column({ nullable: true })
  productId: string;

  @Column({ nullable: true })
  userId: string;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}