export type NotificationCategory =
  | 'TASK_ASSIGNED'
  | 'TASK_STATUS_CHANGED'
  | 'MENTIONED'
  | 'CHAT_MESSAGE'
  | 'TASK_COMMENTED'
  | 'DUE_DATE_APPROACHING'
  | 'PROJECT_INVITATION'
  | 'MEMBER_JOINED_PROJECT'
  | 'ORG_ANNOUNCEMENT';

export interface NotificationCategoryMeta {
  key: NotificationCategory;
  label: string;
  description: string;
  defaultInApp: boolean;
  defaultEmail: boolean;
}

export const NOTIFICATION_CATEGORIES: NotificationCategoryMeta[] = [
  {
    key: 'TASK_ASSIGNED',
    label: 'Task assigned to me',
    description: 'When someone assigns you to a task or subtask.',
    defaultInApp: true,
    defaultEmail: true,
  },
  {
    key: 'TASK_STATUS_CHANGED',
    label: 'Task status changed',
    description: 'When a task moves across workflow columns (e.g. To Do → Review → Done).',
    defaultInApp: true,
    defaultEmail: false,
  },
  {
    key: 'MENTIONED',
    label: 'Someone mentions me',
    description: 'When a teammate tags you using @handle in a task or project chat.',
    defaultInApp: true,
    defaultEmail: true,
  },
  {
    key: 'CHAT_MESSAGE',
    label: 'Project chat message',
    description: 'When someone sends a new message in a project chat you belong to.',
    defaultInApp: true,
    defaultEmail: false,
  },
  {
    key: 'DUE_DATE_APPROACHING',
    label: 'Due date approaching',
    description: 'Reminders before an assigned task deadline.',
    defaultInApp: true,
    defaultEmail: true,
  },
  {
    key: 'PROJECT_INVITATION',
    label: 'Personal project invitation',
    description: 'When someone invites you to collaborate on a personal project.',
    defaultInApp: true,
    defaultEmail: true,
  },
  {
    key: 'MEMBER_JOINED_PROJECT',
    label: 'Project invitation accepted',
    description: 'When someone accepts a personal project invitation you sent.',
    defaultInApp: true,
    defaultEmail: false,
  },
  {
    key: 'ORG_ANNOUNCEMENT',
    label: 'Organization announcement',
    description: 'Important broadcasts sent by organization Owners or Admins.',
    defaultInApp: true,
    defaultEmail: true,
  },
];

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface ChannelPreference {
  inApp: boolean;
  email: boolean;
}

export interface ResolvedCategoryPreference extends ChannelPreference {
  mandatoryInApp: boolean;
  mandatoryEmail: boolean;
  disabledByOrg: boolean;
}

export type CategoryPreferencesMap = Record<NotificationCategory, ChannelPreference>;
export type ResolvedPreferencesMap = Record<NotificationCategory, ResolvedCategoryPreference>;

export interface NotificationRecord {
  id: string;
  type: NotificationCategory;
  title: string;
  message: string;
  actionUrl: string | null;
  organizationId: string | null;
  projectId: string | null;
  boardId: string | null;
  taskId: string | null;
  isRead: boolean;
  readAt: string | null;
  suppressedByDnd: boolean;
  createdAt: string;
  actor: { id: string; name: string; email: string } | null;
}

export interface DndSettings {
  enabled: boolean;
  startTime: string;
  endTime: string;
  timezone: string;
  days: Weekday[];
  pausedUntil: string | null;
  disableEmail: boolean;
  activeNow: boolean;
}

export interface PersonalNotificationPreferencesResponse {
  userId: string;
  organizationId: string | null;
  rawPreferences: Partial<Record<NotificationCategory, Partial<ChannelPreference>>>;
  effectivePreferences: ResolvedPreferencesMap;
  dnd: DndSettings;
}

export interface UpdatePersonalPreferencesInput {
  preferences?: Partial<Record<NotificationCategory, Partial<ChannelPreference>>>;
  dndEnabled?: boolean;
  dndStartTime?: string;
  dndEndTime?: string;
  dndTimezone?: string;
  dndDays?: Weekday[];
  dndDisableEmail?: boolean;
}

export interface OrganizationNotificationSettings {
  id: string;
  organizationId: string;
  emailNotificationsEnabled: boolean;
  inAppNotificationsEnabled: boolean;
  taskNotificationsEnabled: boolean;
  dueDateRemindersEnabled: boolean;
  dueDateReminderHoursBefore: number;
  announcementNotificationsEnabled: boolean;
  defaultPreferences: CategoryPreferencesMap;
  mandatoryRules: CategoryPreferencesMap;
  updatedAt: string;
}

export type UpdateOrganizationNotificationSettingsInput = Partial<
  Omit<OrganizationNotificationSettings, 'id' | 'organizationId' | 'updatedAt'>
>;
