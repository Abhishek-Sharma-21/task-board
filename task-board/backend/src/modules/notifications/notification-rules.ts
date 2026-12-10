import {
  DEFAULT_CATEGORY_PREFERENCES,
  DEFAULT_MANDATORY_RULES,
  NotificationCategory,
  WEEKDAYS,
  type CategoryPreferencesMap,
  type Weekday,
} from './notification.constants.js';
import type { OrganizationNotificationSettingsEntity } from './entities/organization-notification-settings.entity.js';
import type {
  UserCategoryOverrides,
  UserNotificationPreferencesEntity,
} from './entities/user-notification-preferences.entity.js';

export interface ResolvedCategoryPreference {
  inApp: boolean;
  email: boolean;
  mandatoryInApp: boolean;
  mandatoryEmail: boolean;
  disabledByOrg: boolean;
}

export type ResolvedPreferencesMap = Record<NotificationCategory, ResolvedCategoryPreference>;

const SHORT_WEEKDAY_MAP: Record<string, Weekday> = {
  Mon: 'Mon',
  Tue: 'Tue',
  Wed: 'Wed',
  Thu: 'Thu',
  Fri: 'Fri',
  Sat: 'Sat',
  Sun: 'Sun',
};

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function getLocalClock(now: Date, timezone: string): {
  weekday: Weekday;
  prevWeekday: Weekday;
  minutes: number;
} {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  const parts = formatter.formatToParts(now);
  const weekdayPart = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hourPart = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minutePart = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');

  const weekday = SHORT_WEEKDAY_MAP[weekdayPart] ?? 'Mon';
  const idx = WEEKDAYS.indexOf(weekday);
  const prevWeekday = WEEKDAYS[(idx + 6) % 7];

  return {
    weekday,
    prevWeekday,
    minutes: hourPart * 60 + minutePart,
  };
}

/** Determine whether Do Not Disturb or a temporary notification pause is currently active. */
export function isDndActive(
  prefs: Pick<
    UserNotificationPreferencesEntity,
    'dndEnabled' | 'dndStartTime' | 'dndEndTime' | 'dndTimezone' | 'dndDays' | 'pausedUntil'
  >,
  now = new Date(),
): boolean {
  if (prefs.pausedUntil && new Date(prefs.pausedUntil).getTime() > now.getTime()) {
    return true;
  }

  if (!prefs.dndEnabled) {
    return false;
  }

  const days = prefs.dndDays?.length ? prefs.dndDays : WEEKDAYS;
  const startMinutes = parseMinutes(prefs.dndStartTime);
  const endMinutes = parseMinutes(prefs.dndEndTime);
  const { weekday, prevWeekday, minutes } = getLocalClock(now, prefs.dndTimezone);

  if (startMinutes === endMinutes) {
    return days.includes(weekday);
  }

  if (startMinutes < endMinutes) {
    return days.includes(weekday) && minutes >= startMinutes && minutes < endMinutes;
  }

  // Overnight schedule (e.g. 22:00 -> 08:00)
  if (minutes >= startMinutes) {
    return days.includes(weekday);
  }
  if (minutes < endMinutes) {
    return days.includes(prevWeekday);
  }
  return false;
}

export function computePauseUntil(
  preset: '1h' | '4h' | 'tomorrow' | 'resume',
  now = new Date(),
): Date | null {
  if (preset === 'resume') return null;
  if (preset === '1h') return new Date(now.getTime() + 60 * 60 * 1000);
  if (preset === '4h') return new Date(now.getTime() + 4 * 60 * 60 * 1000);
  // "Until tomorrow": next day at 09:00 UTC (or ~16h fallback if local tz differs cleanly)
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  tomorrow.setHours(9, 0, 0, 0);
  return tomorrow;
}

function isGroupDisabledByOrg(
  orgSettings: OrganizationNotificationSettingsEntity | null,
  category: NotificationCategory,
): boolean {
  if (!orgSettings) return false;
  if (
    !orgSettings.taskNotificationsEnabled &&
    [
      NotificationCategory.TASK_ASSIGNED,
      NotificationCategory.TASK_STATUS_CHANGED,
      NotificationCategory.MENTIONED,
      NotificationCategory.TASK_COMMENTED,
    ].includes(category)
  ) {
    return true;
  }
  if (
    !orgSettings.dueDateRemindersEnabled &&
    category === NotificationCategory.DUE_DATE_APPROACHING
  ) {
    return true;
  }
  if (
    !orgSettings.announcementNotificationsEnabled &&
    category === NotificationCategory.ORG_ANNOUNCEMENT
  ) {
    return true;
  }
  return false;
}

/** Merge org defaults, user personal overrides, and mandatory org rules cleanly. */
export function resolveEffectivePreferences(
  orgSettings: OrganizationNotificationSettingsEntity | null,
  userPrefs: Pick<UserNotificationPreferencesEntity, 'preferences'> | null,
): ResolvedPreferencesMap {
  const orgDefaults: CategoryPreferencesMap =
    orgSettings?.defaultPreferences ?? DEFAULT_CATEGORY_PREFERENCES;
  const orgMandatory: CategoryPreferencesMap =
    orgSettings?.mandatoryRules ?? DEFAULT_MANDATORY_RULES;
  const userOverrides: UserCategoryOverrides = userPrefs?.preferences ?? {};

  const resolved = {} as ResolvedPreferencesMap;

  for (const category of Object.values(NotificationCategory)) {
    const def = orgDefaults[category] ?? DEFAULT_CATEGORY_PREFERENCES[category];
    const override = userOverrides[category];
    const mandatory = orgMandatory[category] ?? { inApp: false, email: false };
    const groupDisabled = isGroupDisabledByOrg(orgSettings, category);

    const orgAllowsInApp = orgSettings ? orgSettings.inAppNotificationsEnabled && !groupDisabled : true;
    const orgAllowsEmail = orgSettings ? orgSettings.emailNotificationsEnabled && !groupDisabled : true;

    let inApp = override?.inApp ?? def.inApp;
    let email = override?.email ?? def.email;

    if (mandatory.inApp) inApp = true;
    if (mandatory.email) email = true;

    if (!orgAllowsInApp) inApp = false;
    if (!orgAllowsEmail) email = false;

    resolved[category] = {
      inApp,
      email,
      mandatoryInApp: Boolean(mandatory.inApp && orgAllowsInApp),
      mandatoryEmail: Boolean(mandatory.email && orgAllowsEmail),
      disabledByOrg: groupDisabled || (!orgAllowsInApp && !orgAllowsEmail),
    };
  }

  return resolved;
}
