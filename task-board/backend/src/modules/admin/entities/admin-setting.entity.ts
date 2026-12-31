import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { AdminEntity } from './admin.entity.js';

@Entity({ name: 'admin_settings' })
export class AdminSetting {
  @PrimaryColumn({ type: 'varchar', length: 80 })
  key: string;

  @Column({ type: 'jsonb' })
  value: Record<string, unknown>;

  @Column({ type: 'uuid', nullable: true, default: null })
  updatedByAdminId: string | null;

  @ManyToOne(() => AdminEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updatedByAdminId' })
  updatedByAdmin: Relation<AdminEntity> | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
