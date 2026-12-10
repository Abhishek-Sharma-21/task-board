import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OrganizationRole } from '../organizations/entities/organization-member.entity.js';
import { NotificationCategory } from './notification.constants.js';
import { NotificationsService } from './notifications.service.js';

function makeRepoMock() {
  return {
    findOne: vi.fn(),
    find: vi.fn().mockResolvedValue([]),
    findAndCount: vi.fn().mockResolvedValue([[], 0]),
    count: vi.fn().mockResolvedValue(1),
    create: vi.fn((val) => val),
    save: vi.fn(async (val) => ({ id: 'notif-1', createdAt: new Date(), ...val })),
    update: vi.fn().mockResolvedValue(undefined),
  };
}

describe('NotificationsService', () => {
  it('blocks organization MEMBER from reading or updating org notification settings (403)', async () => {
    const orgRepo = makeRepoMock();
    orgRepo.findOne.mockResolvedValue({ id: 'org-1', name: 'Acme' });
    const orgMemberRepo = makeRepoMock();
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-member',
      role: OrganizationRole.MEMBER,
    });

    const service = new NotificationsService(
      makeRepoMock() as never,
      makeRepoMock() as never,
      makeRepoMock() as never,
      orgMemberRepo as never,
      orgRepo as never,
      makeRepoMock() as never,
      { publishNotification: vi.fn() } as never,
      { sendEmail: vi.fn() } as never,
    );

    await expect(
      service.getOrganizationSettings('org-1', 'user-member'),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.updateOrganizationSettings('org-1', 'user-member', {
        emailNotificationsEnabled: false,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('publishes live Ably notifications, skips actor, and suppresses toast/email during active DND except urgent security alerts', async () => {
    const notificationRepo = makeRepoMock();
    const orgSettingsRepo = makeRepoMock();
    orgSettingsRepo.findOne.mockResolvedValue({
      id: 'os-1',
      organizationId: 'org-1',
      emailNotificationsEnabled: true,
      inAppNotificationsEnabled: true,
      taskNotificationsEnabled: true,
      dueDateRemindersEnabled: true,
      dueDateReminderHoursBefore: 24,
      announcementNotificationsEnabled: true,
      defaultPreferences: {
        [NotificationCategory.TASK_ASSIGNED]: { inApp: true, email: true },
        [NotificationCategory.TASK_STATUS_CHANGED]: { inApp: true, email: false },
        [NotificationCategory.MENTIONED]: { inApp: true, email: true },
        [NotificationCategory.TASK_COMMENTED]: { inApp: true, email: false },
        [NotificationCategory.DUE_DATE_APPROACHING]: { inApp: true, email: true },
        [NotificationCategory.PROJECT_INVITATION]: { inApp: true, email: true },
        [NotificationCategory.MEMBER_JOINED_PROJECT]: { inApp: true, email: false },
        [NotificationCategory.ORG_ANNOUNCEMENT]: { inApp: true, email: true },
      },
      mandatoryRules: {},
    });

    const userPrefsRepo = makeRepoMock();
    userPrefsRepo.find.mockResolvedValue([
      {
        userId: 'user-dnd',
        preferences: {},
        dndEnabled: false,
        dndStartTime: '22:00',
        dndEndTime: '08:00',
        dndTimezone: 'UTC',
        dndDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        pausedUntil: new Date(Date.now() + 60 * 60 * 1000),
        dndDisableEmail: true,
      },
    ]);

    const userRepo = makeRepoMock();
    userRepo.find.mockResolvedValue([
      { id: 'user-dnd', name: 'Quiet User', email: 'quiet@example.com' },
    ]);
    userRepo.findOne.mockResolvedValue({
      id: 'actor-1',
      name: 'Actor',
      email: 'actor@example.com',
    });

    const ablyService = { publishNotification: vi.fn().mockResolvedValue(true) };
    const emailService = { sendEmail: vi.fn().mockResolvedValue({ message: 'ok' }) };

    const service = new NotificationsService(
      notificationRepo as never,
      orgSettingsRepo as never,
      userPrefsRepo as never,
      makeRepoMock() as never,
      makeRepoMock() as never,
      userRepo as never,
      ablyService as never,
      emailService as never,
    );

    // Non-urgent event during DND: suppress email & live toast, exclude actor-1
    await service.emitToUsers({
      actorId: 'actor-1',
      recipientIds: ['actor-1', 'user-dnd'],
      organizationId: 'org-1',
      type: NotificationCategory.TASK_ASSIGNED,
      title: 'Task assigned',
      message: 'You were assigned',
    });

    expect(emailService.sendEmail).not.toHaveBeenCalled();
    expect(ablyService.publishNotification).toHaveBeenCalledTimes(1);
    expect(ablyService.publishNotification).toHaveBeenCalledWith(
      'user-dnd',
      expect.objectContaining({ suppressToast: true }),
    );

    // Security alert bypasses DND suppression
    await service.emitToUsers({
      actorId: 'actor-1',
      recipientIds: ['user-dnd'],
      organizationId: 'org-1',
      type: NotificationCategory.TASK_ASSIGNED,
      title: 'Security alert',
      message: 'Unusual login activity',
      isUrgentSecurity: true,
    });

    expect(emailService.sendEmail).toHaveBeenCalledTimes(1);
    expect(ablyService.publishNotification).toHaveBeenLastCalledWith(
      'user-dnd',
      expect.objectContaining({ suppressToast: false }),
    );
  });
});
