import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToastStore } from '../../../store/toast.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { notificationsApi } from '../api/notifications.api';
import { useNotificationsStore } from './notifications.store';
import type {
  NotificationRecord,
  OrganizationNotificationSettings,
  PersonalNotificationPreferencesResponse,
} from '../types/notification.types';

function makeNotification(overrides: Partial<NotificationRecord> = {}): NotificationRecord {
  return {
    id: 'n1',
    type: 'TASK_ASSIGNED',
    title: 'Task assigned: Demo',
    message: 'You were assigned to "Demo".',
    actionUrl: '/organizations/org-1/projects/p1/board?boardId=b1',
    organizationId: 'org-1',
    projectId: 'p1',
    boardId: 'b1',
    taskId: 't1',
    isRead: false,
    readAt: null,
    suppressedByDnd: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    actor: { id: 'u2', name: 'Owner', email: 'owner@example.com' },
    ...overrides,
  };
}

function makePreferences(
  overrides: Partial<PersonalNotificationPreferencesResponse> = {},
): PersonalNotificationPreferencesResponse {
  const base = {
    inApp: true,
    email: true,
    mandatoryInApp: false,
    mandatoryEmail: false,
    disabledByOrg: false,
  };
  return {
    userId: 'u1',
    organizationId: 'org-1',
    rawPreferences: {},
    effectivePreferences: {
      TASK_ASSIGNED: { ...base },
      TASK_STATUS_CHANGED: { ...base, email: false },
      MENTIONED: { ...base },
      TASK_COMMENTED: { ...base, email: false },
      DUE_DATE_APPROACHING: { ...base },
      PROJECT_INVITATION: { ...base },
      MEMBER_JOINED_PROJECT: { ...base, email: false },
      ORG_ANNOUNCEMENT: { ...base, mandatoryInApp: true },
    },
    dnd: {
      enabled: false,
      startTime: '22:00',
      endTime: '08:00',
      timezone: 'UTC',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      pausedUntil: null,
      disableEmail: true,
      activeNow: false,
    },
    ...overrides,
  };
}

function makeOrgSettings(): OrganizationNotificationSettings {
  const pref = { inApp: true, email: true };
  return {
    id: 'os-1',
    organizationId: 'org-1',
    emailNotificationsEnabled: true,
    inAppNotificationsEnabled: true,
    taskNotificationsEnabled: true,
    dueDateRemindersEnabled: true,
    dueDateReminderHoursBefore: 24,
    announcementNotificationsEnabled: true,
    defaultPreferences: {
      TASK_ASSIGNED: { ...pref },
      TASK_STATUS_CHANGED: { ...pref, email: false },
      MENTIONED: { ...pref },
      TASK_COMMENTED: { ...pref, email: false },
      DUE_DATE_APPROACHING: { ...pref },
      PROJECT_INVITATION: { ...pref },
      MEMBER_JOINED_PROJECT: { ...pref, email: false },
      ORG_ANNOUNCEMENT: { ...pref },
    },
    mandatoryRules: {
      TASK_ASSIGNED: { inApp: false, email: false },
      TASK_STATUS_CHANGED: { inApp: false, email: false },
      MENTIONED: { inApp: false, email: false },
      TASK_COMMENTED: { inApp: false, email: false },
      DUE_DATE_APPROACHING: { inApp: false, email: false },
      PROJECT_INVITATION: { inApp: false, email: false },
      MEMBER_JOINED_PROJECT: { inApp: false, email: false },
      ORG_ANNOUNCEMENT: { inApp: false, email: false },
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('useNotificationsStore', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({ accessToken: 'tok-1' });
    useNotificationsStore.getState().reset();
    useToastStore.getState().clearToasts();
  });

  afterEach(() => {
    useToastStore.getState().clearToasts();
  });

  it('fetches the inbox and optimistically marks a notification read', async () => {
    const listSpy = vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      data: [makeNotification(), makeNotification({ id: 'n2', isRead: true, title: 'Read item' })],
      unreadCount: 1,
      pagination: { total: 2, page: 1, limit: 10, totalPages: 1 },
    });
    const markReadSpy = vi.spyOn(notificationsApi, 'markRead').mockResolvedValue({ unreadCount: 0 });

    await useNotificationsStore.getState().fetchNotifications();
    expect(listSpy).toHaveBeenCalledWith('tok-1', 1, 10);
    expect(useNotificationsStore.getState().items).toHaveLength(2);
    expect(useNotificationsStore.getState().unreadCount).toBe(1);

    await useNotificationsStore.getState().markAsRead('n1');

    const state = useNotificationsStore.getState();
    expect(markReadSpy).toHaveBeenCalledWith('n1', 'tok-1');
    expect(state.items.find((n) => n.id === 'n1')?.isRead).toBe(true);
    expect(state.items.find((n) => n.id === 'n1')?.readAt).toBeTruthy();
    expect(state.unreadCount).toBe(0);
  });

  it('rolls back the optimistic read when the API call fails', async () => {
    useNotificationsStore.setState({
      items: [makeNotification()],
      unreadCount: 1,
    });
    vi.spyOn(notificationsApi, 'markRead').mockRejectedValue(new Error('offline'));

    await useNotificationsStore.getState().markAsRead('n1');

    expect(useNotificationsStore.getState().items[0].isRead).toBe(false);
    expect(useNotificationsStore.getState().unreadCount).toBe(1);
  });

  it('marks all notifications read and rolls back with an error toast on failure', async () => {
    useNotificationsStore.setState({
      items: [makeNotification(), makeNotification({ id: 'n2' })],
      unreadCount: 2,
    });
    vi.spyOn(notificationsApi, 'markAllRead').mockRejectedValue(new Error('offline'));

    await useNotificationsStore.getState().markAllAsRead();

    const toasts = useToastStore.getState().toasts;
    expect(toasts.at(-1)).toMatchObject({
      variant: 'error',
      title: 'Failed to mark notifications as read',
      description: 'offline',
    });
    expect(useNotificationsStore.getState().items.every((n) => !n.isRead)).toBe(true);
    expect(useNotificationsStore.getState().unreadCount).toBe(2);
  });

  it('loads and saves personal preferences, pause state, organization settings, and announcements', async () => {
    const initial = makePreferences();
    const updated = makePreferences({
      rawPreferences: { TASK_ASSIGNED: { email: false } },
    });
    const paused = makePreferences({
      dnd: { ...initial.dnd, pausedUntil: '2026-01-01T10:00:00.000Z', activeNow: true },
    });
    const orgSettings = makeOrgSettings();

    vi.spyOn(notificationsApi, 'getPersonalPreferences').mockResolvedValue(initial);
    const updatePrefsSpy = vi
      .spyOn(notificationsApi, 'updatePersonalPreferences')
      .mockResolvedValue(updated);
    const pauseSpy = vi.spyOn(notificationsApi, 'pauseNotifications').mockResolvedValue(paused);
    vi.spyOn(notificationsApi, 'getOrganizationSettings').mockResolvedValue(orgSettings);
    const updateOrgSpy = vi
      .spyOn(notificationsApi, 'updateOrganizationSettings')
      .mockResolvedValue({ ...orgSettings, emailNotificationsEnabled: false });
    const announceSpy = vi
      .spyOn(notificationsApi, 'sendAnnouncement')
      .mockResolvedValue({ message: 'Announcement sent', recipientCount: 4 });

    await useNotificationsStore.getState().fetchPersonalPreferences('org-1');
    expect(useNotificationsStore.getState().preferences?.userId).toBe('u1');

    const saved = await useNotificationsStore.getState().updatePersonalPreferences(
      { preferences: { TASK_ASSIGNED: { email: false } }, dndEnabled: true },
      'org-1',
    );
    expect(updatePrefsSpy).toHaveBeenCalledWith(
      { preferences: { TASK_ASSIGNED: { email: false } }, dndEnabled: true },
      'org-1',
      'tok-1',
    );
    expect(saved?.rawPreferences.TASK_ASSIGNED?.email).toBe(false);

    const pausedResult = await useNotificationsStore.getState().pauseNotifications('1h', 'org-1');
    expect(pauseSpy).toHaveBeenCalledWith('1h', expect.any(String), 'org-1', 'tok-1');
    expect(pausedResult?.dnd.activeNow).toBe(true);

    await useNotificationsStore.getState().fetchOrganizationSettings('org-1');
    expect(useNotificationsStore.getState().orgSettings?.dueDateReminderHoursBefore).toBe(24);

    const updatedOrg = await useNotificationsStore.getState().updateOrganizationSettings('org-1', {
      emailNotificationsEnabled: false,
    });
    expect(updateOrgSpy).toHaveBeenCalledWith(
      'org-1',
      { emailNotificationsEnabled: false },
      'tok-1',
    );
    expect(updatedOrg?.emailNotificationsEnabled).toBe(false);

    const sent = await useNotificationsStore
      .getState()
      .sendAnnouncement('org-1', { title: 'Maintenance', message: 'Deploy at 10 PM' });
    expect(announceSpy).toHaveBeenCalledWith(
      'org-1',
      { title: 'Maintenance', message: 'Deploy at 10 PM' },
      'tok-1',
    );
    expect(sent).toBe(true);
    expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
      variant: 'success',
      title: 'Announcement sent',
      description: 'Delivered to 4 members',
    });
  });

  it('reports save failures without throwing and keeps the error in state', async () => {
    vi.spyOn(notificationsApi, 'updatePersonalPreferences').mockRejectedValue(new Error('boom'));

    const result = await useNotificationsStore
      .getState()
      .updatePersonalPreferences({ dndEnabled: true }, 'org-1');

    expect(result).toBeNull();
    expect(useNotificationsStore.getState().savingPreferences).toBe(false);
    expect(useNotificationsStore.getState().error).toBe('boom');
    expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
      variant: 'error',
      title: 'Could not save preferences',
    });
  });
});
