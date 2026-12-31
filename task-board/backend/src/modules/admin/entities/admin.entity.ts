import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum AdminRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
}

@Entity({ name: 'admins' })
export class AdminEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 254, unique: true })
  email: string;

  @Column({ type: 'varchar' })
  password: string;

  @Column({
    type: 'enum',
    enum: AdminRole,
    default: AdminRole.ADMIN,
  })
  role: AdminRole;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  isEmailVerified: boolean;

  @Column({ type: 'varchar', nullable: true, default: null })
  emailVerificationOtpHash: string | null;

  @Column({ type: 'timestamptz', nullable: true, default: null })
  emailVerificationOtpExpiresAt: Date | null;

  @Column({ type: 'int', default: 0 })
  emailVerificationOtpAttempts: number;

  @Column({ type: 'varchar', nullable: true, default: null })
  passwordChangeOtpHash: string | null;

  @Column({ type: 'timestamptz', nullable: true, default: null })
  passwordChangeOtpExpiresAt: Date | null;

  @Column({ type: 'int', default: 0 })
  passwordChangeOtpAttempts: number;

  @Column({ type: 'timestamptz', nullable: true, default: null })
  lastLoginAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
