import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../organizations/entities/organization.entity.js';
import {
  DEFAULT_CATEGORY_PREFERENCES,
  DEFAULT_MANDATORY_RULES,
  cloneCategoryMap,
  type CategoryPreferencesMap,
} from '../notification.constants.js';

@Entity({ name: 'organization_notification_settings' })
export class OrganizationNotificationSettingsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', unique: true })
  organizationId: string;

  @OneToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'boolean', default: true })
  emailNotificationsEnabled: boolean;

  @Column({ type: 'boolean', default: true })
  inAppNotificationsEnabled: boolean;

  @Column({ type: 'boolean', default: true })
  taskNotificationsEnabled: boolean;

  @Column({ type: 'boolean', default: true })
  dueDateRemindersEnabled: boolean;

  @Column({ type: 'int', default: 24 })
  dueDateReminderHoursBefore: number;

  @Column({ type: 'boolean', default: true })
  announcementNotificationsEnabled: boolean;

  @Column({
    type: 'jsonb',
    default: () => `'${JSON.stringify(DEFAULT_CATEGORY_PREFERENCES)}'`,
  })
  defaultPreferences: CategoryPreferencesMap = cloneCategoryMap(DEFAULT_CATEGORY_PREFERENCES);

  @Column({
    type: 'jsonb',
    default: () => `'${JSON.stringify(DEFAULT_MANDATORY_RULES)}'`,
  })
  mandatoryRules: CategoryPreferencesMap = cloneCategoryMap(DEFAULT_MANDATORY_RULES);

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
