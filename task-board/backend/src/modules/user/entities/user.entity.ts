import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum PlatformRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  USER = 'USER',
}

@Entity({ name: 'users' })
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', unique: true })
  email: string;

  @Column({ type: 'varchar' })
  password: string;

  @Column({ type: 'enum', enum: PlatformRole, default: PlatformRole.USER })
  platformRole: PlatformRole;

  @Column({ type: 'varchar', default: '' })
  avatarUrl: string;

  @Column({ type: 'boolean', default: false })
  isEmailVerified: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'varchar', nullable: true, default: null })
  emailVerificationOtpHash: string | null;

  @Column({ type: 'timestamp', nullable: true, default: null })
  emailVerificationOtpExpiresAt: Date | null;

  @Column({ type: 'int', default: 0 })
  emailVerificationOtpAttempts: number;

  @Column({ type: 'varchar', nullable: true, default: null })
  passwordResetOtpHash: string | null;

  @Column({ type: 'timestamp', nullable: true, default: null })
  passwordResetOtpExpiresAt: Date | null;

  @Column({ type: 'int', default: 0 })
  passwordResetOtpAttempts: number;

  @Index()
  @Column({ type: 'varchar', nullable: true, default: null })
  passwordResetTokenHash: string | null;

  @Column({ type: 'timestamp', nullable: true, default: null })
  passwordResetTokenExpiresAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
