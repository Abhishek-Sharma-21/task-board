export enum NotificationCategory {
  TASK_ASSIGNED = 'TASK_ASSIGNED',
  TASK_STATUS_CHANGED = 'TASK_STATUS_CHANGED',
  MENTIONED = 'MENTIONED',
  TASK_COMMENTED = 'TASK_COMMENTED',
  DUE_DATE_APPROACHING = 'DUE_DATE_APPROACHING',
  PROJECT_INVITATION = 'PROJECT_INVITATION',
  MEMBER_JOINED_PROJECT = 'MEMBER_JOINED_PROJECT',
  ORG_ANNOUNCEMENT = 'ORG_ANNOUNCEMENT',
  CHAT_MESSAGE = 'CHAT_MESSAGE',
}

export interface ChannelPreference {
  inApp: boolean;
  email: boolean;
}

export type CategoryPreferencesMap = Record<NotificationCategory, ChannelPreference>;

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const DEFAULT_CATEGORY_PREFERENCES: CategoryPreferencesMap = {
  [NotificationCategory.TASK_ASSIGNED]: { inApp: true, email: true },
  [NotificationCategory.TASK_STATUS_CHANGED]: { inApp: true, email: false },
  [NotificationCategory.MENTIONED]: { inApp: true, email: true },
  [NotificationCategory.TASK_COMMENTED]: { inApp: true, email: false },
  [NotificationCategory.DUE_DATE_APPROACHING]: { inApp: true, email: true },
  [NotificationCategory.PROJECT_INVITATION]: { inApp: true, email: true },
  [NotificationCategory.MEMBER_JOINED_PROJECT]: { inApp: true, email: false },
  [NotificationCategory.ORG_ANNOUNCEMENT]: { inApp: true, email: true },
  [NotificationCategory.CHAT_MESSAGE]: { inApp: true, email: false },
};

export const DEFAULT_MANDATORY_RULES: CategoryPreferencesMap = {
  [NotificationCategory.TASK_ASSIGNED]: { inApp: false, email: false },
  [NotificationCategory.TASK_STATUS_CHANGED]: { inApp: false, email: false },
  [NotificationCategory.MENTIONED]: { inApp: false, email: false },
  [NotificationCategory.TASK_COMMENTED]: { inApp: false, email: false },
  [NotificationCategory.DUE_DATE_APPROACHING]: { inApp: false, email: false },
  [NotificationCategory.PROJECT_INVITATION]: { inApp: false, email: false },
  [NotificationCategory.MEMBER_JOINED_PROJECT]: { inApp: false, email: false },
  [NotificationCategory.ORG_ANNOUNCEMENT]: { inApp: false, email: false },
  [NotificationCategory.CHAT_MESSAGE]: { inApp: false, email: false },
};

export function cloneCategoryMap(source: CategoryPreferencesMap): CategoryPreferencesMap {
  const result = {} as CategoryPreferencesMap;
  for (const key of Object.values(NotificationCategory)) {
    result[key] = { ...source[key] };
  }
  return result;
}
