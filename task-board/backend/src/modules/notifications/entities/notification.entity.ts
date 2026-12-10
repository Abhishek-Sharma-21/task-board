import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserEntity } from '../../user/entities/user.entity.js';
import { NotificationCategory } from '../notification.constants.js';

@Entity({ name: 'notifications' })
@Index(['recipientId', 'createdAt'])
export class NotificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  recipientId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipientId' })
  recipient: UserEntity;

  @Column({ type: 'uuid', nullable: true, default: null })
  actorId: string | null;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actorId' })
  actor: UserEntity | null;

  @Column({ type: 'uuid', nullable: true, default: null })
  organizationId: string | null;

  @Column({ type: 'uuid', nullable: true, default: null })
  projectId: string | null;

  @Column({ type: 'uuid', nullable: true, default: null })
  boardId: string | null;

  @Column({ type: 'uuid', nullable: true, default: null })
  taskId: string | null;

  @Column({ type: 'enum', enum: NotificationCategory })
  type: NotificationCategory;

  @Column({ type: 'varchar', length: 180 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'varchar', length: 500, nullable: true, default: null })
  actionUrl: string | null;

  @Column({ type: 'boolean', default: false })
  isRead: boolean;

  @Column({ type: 'timestamp', nullable: true, default: null })
  readAt: Date | null;

  @Column({ type: 'boolean', default: false })
  emailSent: boolean;

  @Column({ type: 'boolean', default: false })
  suppressedByDnd: boolean;

  @Column({ type: 'boolean', default: false })
  isUrgentSecurity: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
