import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  NotificationCategory,
  WEEKDAYS,
  type Weekday,
} from '../notification.constants.js';

export class UpdatePersonalNotificationPreferencesDto {
  @IsOptional()
  @IsObject()
  preferences?: Partial<
    Record<NotificationCategory, { inApp?: boolean; email?: boolean }>
  >;

  @IsOptional()
  @IsBoolean()
  dndEnabled?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'dndStartTime must be HH:mm (24-hour format)',
  })
  dndStartTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'dndEndTime must be HH:mm (24-hour format)',
  })
  dndEndTime?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  dndTimezone?: string;

  @IsOptional()
  @IsArray()
  @IsIn(WEEKDAYS, { each: true })
  dndDays?: Weekday[];

  @IsOptional()
  @IsBoolean()
  dndDisableEmail?: boolean;
}

export class PauseNotificationsDto {
  @IsIn(['1h', '4h', 'tomorrow', 'resume'])
  preset: '1h' | '4h' | 'tomorrow' | 'resume';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}

export class UpdateOrganizationNotificationSettingsDto {
  @IsOptional()
  @IsBoolean()
  emailNotificationsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  inAppNotificationsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  taskNotificationsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  dueDateRemindersEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(168)
  dueDateReminderHoursBefore?: number;

  @IsOptional()
  @IsBoolean()
  announcementNotificationsEnabled?: boolean;

  @IsOptional()
  @IsObject()
  defaultPreferences?: Partial<
    Record<NotificationCategory, { inApp?: boolean; email?: boolean }>
  >;

  @IsOptional()
  @IsObject()
  mandatoryRules?: Partial<
    Record<NotificationCategory, { inApp?: boolean; email?: boolean }>
  >;
}

export class CreateOrganizationAnnouncementDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message: string;

  @IsOptional()
  @IsEnum(NotificationCategory)
  category?: NotificationCategory;
}
