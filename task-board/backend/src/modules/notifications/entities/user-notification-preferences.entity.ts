import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserEntity } from '../../user/entities/user.entity.js';
import {
  NotificationCategory,
  WEEKDAYS,
  type ChannelPreference,
  type Weekday,
} from '../notification.constants.js';

export type UserCategoryOverrides = Partial<
  Record<NotificationCategory, Partial<ChannelPreference>>
>;

@Entity({ name: 'user_notification_preferences' })
export class UserNotificationPreferencesEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', unique: true })
  userId: string;

  @OneToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: UserEntity;

  /** Stores only user-customized overrides so non-overridden fields inherit org defaults automatically. */
  @Column({ type: 'jsonb', default: () => `'{}'` })
  preferences: UserCategoryOverrides;

  @Column({ type: 'boolean', default: false })
  dndEnabled: boolean;

  @Column({ type: 'varchar', length: 5, default: '22:00' })
  dndStartTime: string;

  @Column({ type: 'varchar', length: 5, default: '08:00' })
  dndEndTime: string;

  @Column({ type: 'varchar', length: 64, default: 'UTC' })
  dndTimezone: string;

  @Column({ type: 'jsonb', default: () => `'${JSON.stringify(WEEKDAYS)}'` })
  dndDays: Weekday[];

  @Column({ type: 'timestamp', nullable: true, default: null })
  pausedUntil: Date | null;

  @Column({ type: 'boolean', default: true })
  dndDisableEmail: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
