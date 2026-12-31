import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { AdminEntity } from './admin.entity.js';

export enum AdminAuditAction {
  ADMIN_LOGIN = 'ADMIN_LOGIN',
  ADMIN_LOGIN_FAILED = 'ADMIN_LOGIN_FAILED',
  ADMIN_LOGOUT = 'ADMIN_LOGOUT',
  ADMIN_EMAIL_VERIFIED = 'ADMIN_EMAIL_VERIFIED',
  ADMIN_PROFILE_UPDATED = 'ADMIN_PROFILE_UPDATED',
  ADMIN_PASSWORD_OTP_SENT = 'ADMIN_PASSWORD_OTP_SENT',
  ADMIN_PASSWORD_CHANGED = 'ADMIN_PASSWORD_CHANGED',
  ADMIN_SETTINGS_UPDATED = 'ADMIN_SETTINGS_UPDATED',
  ADMIN_AUDIT_LOGS_PURGED = 'ADMIN_AUDIT_LOGS_PURGED',
  USER_DEACTIVATED = 'USER_DEACTIVATED',
  USER_REACTIVATED = 'USER_REACTIVATED',
  USER_DELETED = 'USER_DELETED',
}

@Entity({ name: 'admin_audit_logs' })
@Index('IDX_admin_audit_logs_created_at', ['createdAt'])
@Index('IDX_admin_audit_logs_action', ['action'])
@Index('IDX_admin_audit_logs_admin_id', ['adminId'])
export class AdminAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true, default: null })
  adminId: string | null;

  @ManyToOne(() => AdminEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'adminId' })
  admin: Relation<AdminEntity> | null;

  @Column({ type: 'varchar', length: 254 })
  adminEmail: string;

  @Column({ type: 'varchar', length: 120, nullable: true, default: null })
  adminName: string | null;

  @Column({ type: 'varchar', length: 64 })
  action: AdminAuditAction;

  @Column({ type: 'varchar', length: 50, nullable: true, default: null })
  targetType: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true, default: null })
  targetId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, default: null })
  targetLabel: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true, default: null })
  ipAddress: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true, default: null })
  userAgent: string | null;

  @Column({ type: 'jsonb', nullable: true, default: null })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
