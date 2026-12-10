import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { NotificationBell } from '../components/NotificationBell';
import { useNotificationsStore } from '../store/notifications.store';
import type {
  NotificationRecord,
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
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    actor: { id: 'u2', name: 'Owner', email: 'owner@example.com' },
    ...overrides,
  };
}

function makePreferences(activeNow: boolean): PersonalNotificationPreferencesResponse {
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
      TASK_STATUS_CHANGED: { ...base },
      MENTIONED: { ...base },
      TASK_COMMENTED: { ...base },
      DUE_DATE_APPROACHING: { ...base },
      PROJECT_INVITATION: { ...base },
      MEMBER_JOINED_PROJECT: { ...base },
      ORG_ANNOUNCEMENT: { ...base },
    },
    dnd: {
      enabled: activeNow,
      startTime: '22:00',
      endTime: '08:00',
      timezone: 'UTC',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      pausedUntil: activeNow ? '2026-01-01T10:00:00.000Z' : null,
      disableEmail: true,
      activeNow,
    },
  };
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderBell() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <NotificationBell />
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe('NotificationBell', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { id: 'u1', name: 'Rahul', email: 'rahul@example.com', platformRole: 'USER' },
      accessToken: 'tok-1',
    });
    useNotificationsStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useNotificationsStore.getState().reset();
  });

  it('shows unread badge and DND state, opens the inbox, marks all read, and follows item links', () => {
    const fetchNotifications = vi.fn().mockResolvedValue(undefined);
    const fetchPersonalPreferences = vi.fn().mockResolvedValue(undefined);
    const connectRealtime = vi.fn().mockResolvedValue(undefined);
    const markAsRead = vi.fn().mockResolvedValue(undefined);
    const markAllAsRead = vi.fn().mockResolvedValue(undefined);

    useNotificationsStore.setState({
      items: [makeNotification()],
      unreadCount: 3,
      preferences: makePreferences(true),
      fetchNotifications,
      fetchPersonalPreferences,
      connectRealtime,
      disconnectRealtime: vi.fn(),
      markAsRead,
      markAllAsRead,
    });

    renderBell();

    expect(fetchNotifications).toHaveBeenCalled();
    expect(fetchPersonalPreferences).toHaveBeenCalled();
    expect(connectRealtime).toHaveBeenCalledWith('u1');
    expect(screen.getByTestId('notification-unread-badge').textContent).toBe('3');
    expect(screen.getByRole('button', { name: /DND active/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open notifications' }));

    const dialog = screen.getByRole('dialog', { name: 'Notifications inbox' });
    expect(dialog).toBeTruthy();
    expect(screen.getByText('Task assigned: Demo')).toBeTruthy();
    expect(screen.getByText('You were assigned to "Demo".')).toBeTruthy();
    expect(screen.getByText('5m ago')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Mark all read/i }));
    expect(markAllAsRead).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Task assigned: Demo'));

    expect(markAsRead).toHaveBeenCalledWith('n1');
    expect(screen.queryByRole('dialog', { name: 'Notifications inbox' })).toBeNull();
    expect(screen.getByTestId('location').textContent).toBe(
      '/organizations/org-1/projects/p1/board?boardId=b1',
    );
  });

  it('renders an empty inbox state and navigates to notification settings', () => {
    useNotificationsStore.setState({
      items: [],
      unreadCount: 0,
      preferences: makePreferences(false),
      fetchNotifications: vi.fn().mockResolvedValue(undefined),
      fetchPersonalPreferences: vi.fn().mockResolvedValue(undefined),
      connectRealtime: vi.fn().mockResolvedValue(undefined),
      disconnectRealtime: vi.fn(),
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
    });

    renderBell();

    expect(screen.queryByTestId('notification-unread-badge')).toBeNull();
    expect(screen.queryByRole('button', { name: /DND active/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open notifications' }));
    expect(screen.getByText('You are all caught up. No notifications yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Mark all read/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Notification settings' }));
    expect(screen.getByTestId('location').textContent).toBe('/settings/notifications');
  });
});
