import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { UserRole } from '../../../common/constants';

@Entity('users')
export class User {
  [x: string]: any;
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', unique: true })
  email: string;

  @Column({ type: 'varchar' })
  @Exclude()
  password: string;

  @Column({ type: 'varchar' })
  firstName: string;

  @Column({ type: 'varchar' })
  lastName: string;

  @Column({ type: 'varchar', unique: true, nullable: true })
  phoneNumber: string | null;

  @Column({ type: 'boolean', default: false })
  isPhoneVerified: boolean;

  @Column({ type: 'varchar', nullable: true })
  phoneVerificationCode: string | null;

  @Column({ type: 'timestamp', nullable: true })
  phoneVerificationExpires: Date | null;

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.USER,
  })
  role: UserRole;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @BeforeInsert()
  @BeforeUpdate()
  emailToLowerCase() {
    this.email = this.email.toLowerCase();
  }

  get fullName(): string {
    return `${this.firstName} ${this.lastName}`;
  }

  generateVerificationCode(): void {
    this.phoneVerificationCode = Math.floor(100000 + Math.random() * 900000).toString();
    this.phoneVerificationExpires = new Date(Date.now() + 10 * 60 * 1000);
  }

  markPhoneVerified(): void {
    this.isPhoneVerified = true;
    this.phoneVerificationCode = null;
    this.phoneVerificationExpires = null;
  }

  isVerificationCodeValid(code: string): boolean {
    if (!this.phoneVerificationCode || !this.phoneVerificationExpires) {
      return false;
    }
    
    return this.phoneVerificationCode === code && 
           this.phoneVerificationExpires > new Date();
  }
}