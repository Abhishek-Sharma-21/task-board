import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CATEGORY_PREFERENCES,
  DEFAULT_MANDATORY_RULES,
  NotificationCategory,
  cloneCategoryMap,
} from './notification.constants.js';
import type { OrganizationNotificationSettingsEntity } from './entities/organization-notification-settings.entity.js';
import { isDndActive, resolveEffectivePreferences } from './notification-rules.js';

function makeOrgSettings(
  overrides: Partial<OrganizationNotificationSettingsEntity> = {},
): OrganizationNotificationSettingsEntity {
  return {
    id: 'org-set-1',
    organizationId: 'org-1',
    organization: undefined as never,
    emailNotificationsEnabled: true,
    inAppNotificationsEnabled: true,
    taskNotificationsEnabled: true,
    dueDateRemindersEnabled: true,
    dueDateReminderHoursBefore: 24,
    announcementNotificationsEnabled: true,
    defaultPreferences: cloneCategoryMap(DEFAULT_CATEGORY_PREFERENCES),
    mandatoryRules: cloneCategoryMap(DEFAULT_MANDATORY_RULES),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('notification-rules', () => {
  it('inherits org defaults without overriding personal customizations and enforces mandatory rules', () => {
    const defaults = cloneCategoryMap(DEFAULT_CATEGORY_PREFERENCES);
    defaults[NotificationCategory.TASK_STATUS_CHANGED] = { inApp: true, email: true };

    const mandatory = cloneCategoryMap(DEFAULT_MANDATORY_RULES);
    mandatory[NotificationCategory.ORG_ANNOUNCEMENT] = { inApp: true, email: true };

    const orgSettings = makeOrgSettings({
      defaultPreferences: defaults,
      mandatoryRules: mandatory,
    });

    const userPrefs = {
      preferences: {
        // User explicitly kept TASK_ASSIGNED email off, tried turning off ORG_ANNOUNCEMENT
        [NotificationCategory.TASK_ASSIGNED]: { email: false },
        [NotificationCategory.ORG_ANNOUNCEMENT]: { inApp: false, email: false },
      },
    };

    const resolved = resolveEffectivePreferences(orgSettings, userPrefs);

    // Personal override preserved on non-mandatory category
    expect(resolved[NotificationCategory.TASK_ASSIGNED].email).toBe(false);
    expect(resolved[NotificationCategory.TASK_ASSIGNED].inApp).toBe(true);

    // New/non-overridden category inherits org default
    expect(resolved[NotificationCategory.TASK_STATUS_CHANGED].email).toBe(true);

    // Mandatory org rules override personal opt-out
    expect(resolved[NotificationCategory.ORG_ANNOUNCEMENT].inApp).toBe(true);
    expect(resolved[NotificationCategory.ORG_ANNOUNCEMENT].email).toBe(true);
    expect(resolved[NotificationCategory.ORG_ANNOUNCEMENT].mandatoryInApp).toBe(true);
    expect(resolved[NotificationCategory.ORG_ANNOUNCEMENT].mandatoryEmail).toBe(true);
  });

  it('evaluates overnight DND windows, repeat days, and temporary pauses accurately', () => {
    const basePrefs = {
      dndEnabled: true,
      dndStartTime: '22:00',
      dndEndTime: '08:00',
      dndTimezone: 'UTC',
      dndDays: ['Mon', 'Tue'] as Array<'Mon' | 'Tue'>,
      pausedUntil: null,
    };

    // Monday 23:30 UTC -> inside Mon overnight window
    expect(isDndActive(basePrefs, new Date('2026-01-05T23:30:00Z'))).toBe(true);
    // Tuesday 07:30 UTC -> still inside Mon->Tue overnight tail
    expect(isDndActive(basePrefs, new Date('2026-01-06T07:30:00Z'))).toBe(true);
    // Tuesday 12:00 UTC -> outside DND hours
    expect(isDndActive(basePrefs, new Date('2026-01-06T12:00:00Z'))).toBe(false);
    // Thursday 23:00 UTC -> not in dndDays
    expect(isDndActive(basePrefs, new Date('2026-01-08T23:00:00Z'))).toBe(false);

    // Temporary pause overrides disabled schedule
    expect(
      isDndActive(
        {
          ...basePrefs,
          dndEnabled: false,
          pausedUntil: new Date('2026-01-08T15:00:00Z'),
        },
        new Date('2026-01-08T14:00:00Z'),
      ),
    ).toBe(true);
  });
});
