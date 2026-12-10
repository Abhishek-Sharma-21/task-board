import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { OrganizationNotificationSettingsSection } from '../components/OrganizationNotificationSettingsSection';
import { useNotificationsStore } from '../store/notifications.store';
import type { PersonalNotificationPreferencesResponse } from '../types/notification.types';
import { NotificationsSettingsPage } from './NotificationsSettingsPage';

function makePrefsResponse(): PersonalNotificationPreferencesResponse {
  return {
    userId: 'user-1',
    organizationId: 'org-1',
    rawPreferences: {},
    effectivePreferences: {
      TASK_ASSIGNED: { inApp: true, email: true, mandatoryInApp: false, mandatoryEmail: false, disabledByOrg: false },
      TASK_STATUS_CHANGED: { inApp: true, email: false, mandatoryInApp: false, mandatoryEmail: false, disabledByOrg: false },
      MENTIONED: { inApp: true, email: true, mandatoryInApp: false, mandatoryEmail: false, disabledByOrg: false },
      TASK_COMMENTED: { inApp: true, email: false, mandatoryInApp: false, mandatoryEmail: false, disabledByOrg: false },
      DUE_DATE_APPROACHING: { inApp: true, email: true, mandatoryInApp: false, mandatoryEmail: false, disabledByOrg: false },
      PROJECT_INVITATION: { inApp: true, email: true, mandatoryInApp: false, mandatoryEmail: false, disabledByOrg: false },
      MEMBER_JOINED_PROJECT: { inApp: true, email: false, mandatoryInApp: false, mandatoryEmail: false, disabledByOrg: false },
      ORG_ANNOUNCEMENT: { inApp: true, email: true, mandatoryInApp: true, mandatoryEmail: false, disabledByOrg: false },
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
  };
}

describe('Notification settings UI (Personal & Organization)', () => {
  beforeEach(() => {
    useNotificationsStore.getState().reset();
    useOrganizationStore.setState({
      memberships: [
        {
          id: 'm1',
          role: 'Owner',
          joinedAt: '2026-01-01T00:00:00.000Z',
          organization: {
            id: 'org-1',
            name: 'Acme',
            description: null,
            ownerId: 'user-1',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        },
      ],
      selectedOrganizationId: 'org-1',
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders personal notification categories, locks mandatory org rules, and saves DND settings', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(undefined);
    const saveSpy = vi.fn().mockResolvedValue(makePrefsResponse());
    const pauseSpy = vi.fn().mockResolvedValue(makePrefsResponse());

    useNotificationsStore.setState({
      preferences: makePrefsResponse(),
      fetchPersonalPreferences: fetchSpy,
      updatePersonalPreferences: saveSpy,
      pauseNotifications: pauseSpy,
    });

    render(<NotificationsSettingsPage />);

    expect(screen.getByRole('region', { name: 'Personal notifications' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Organization notifications' })).toBeTruthy();
    expect(screen.getByText('Task assigned to me')).toBeTruthy();
    expect(screen.getByText('Task status changed')).toBeTruthy();
    expect(screen.getByText('Someone mentions me')).toBeTruthy();
    expect(screen.getByText('Organization announcement')).toBeTruthy();

    // Mandatory org In-app toggle is locked
    const mandatoryBtn = screen.getByRole('button', {
      name: 'Organization announcement In-app',
    }) as HTMLButtonElement;
    expect(mandatoryBtn.disabled).toBe(true);

    // Toggle DND and submit
    fireEvent.click(screen.getByLabelText('Enable DND'));
    fireEvent.click(screen.getByRole('button', { name: 'Pause 1 hour' }));
    expect(pauseSpy).toHaveBeenCalledWith('1h', 'org-1');

    fireEvent.click(screen.getByRole('button', { name: 'Save notification settings' }));
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          dndEnabled: true,
          dndStartTime: '22:00',
          dndEndTime: '08:00',
        }),
        'org-1',
      );
    });
  });

  it('hides Organization notification settings from Member and shows policy controls for Owner/Admin', () => {
    const fetchOrgSpy = vi.fn().mockResolvedValue(undefined);
    useNotificationsStore.setState({
      fetchOrganizationSettings: fetchOrgSpy,
      orgSettings: {
        id: 'os-1',
        organizationId: 'org-1',
        emailNotificationsEnabled: true,
        inAppNotificationsEnabled: true,
        taskNotificationsEnabled: true,
        dueDateRemindersEnabled: true,
        dueDateReminderHoursBefore: 24,
        announcementNotificationsEnabled: true,
        defaultPreferences: {
          TASK_ASSIGNED: { inApp: true, email: true },
          TASK_STATUS_CHANGED: { inApp: true, email: false },
          MENTIONED: { inApp: true, email: true },
          TASK_COMMENTED: { inApp: true, email: false },
          DUE_DATE_APPROACHING: { inApp: true, email: true },
          PROJECT_INVITATION: { inApp: true, email: true },
          MEMBER_JOINED_PROJECT: { inApp: true, email: false },
          ORG_ANNOUNCEMENT: { inApp: true, email: true },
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
      },
    });

    const { rerender } = render(
      <OrganizationNotificationSettingsSection organizationId="org-1" canManage={false} />,
    );
    expect(screen.queryByText('Organization notification settings')).toBeNull();

    rerender(
      <OrganizationNotificationSettingsSection organizationId="org-1" canManage={true} />,
    );
    expect(screen.getByText('Organization notification settings')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save organization rules' })).toBeTruthy();
  });

  it('shows read-only explanation inside Organization grid when user has Member role', () => {
    useOrganizationStore.setState({
      memberships: [
        {
          id: 'm1',
          role: 'Member',
          joinedAt: '2026-01-01T00:00:00.000Z',
          organization: {
            id: 'org-1',
            name: 'Acme',
            description: null,
            ownerId: 'owner-1',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        },
      ],
      selectedOrganizationId: 'org-1',
    });

    useNotificationsStore.setState({
      preferences: makePrefsResponse(),
      fetchPersonalPreferences: vi.fn().mockResolvedValue(undefined),
    });

    render(<NotificationsSettingsPage />);

    expect(screen.getByRole('region', { name: 'Personal notifications' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Organization notifications' })).toBeTruthy();
    expect(screen.queryByText('Organization notification settings')).toBeNull();
    expect(
      screen.getByText(/managed by your organization Owner or Admin/i),
    ).toBeTruthy();
  });

  it('disables Organization notifications grid when user has 0 organizations', () => {
    useOrganizationStore.setState({
      memberships: [],
      selectedOrganizationId: null,
    });
    useNotificationsStore.setState({
      preferences: makePrefsResponse(),
      fetchPersonalPreferences: vi.fn().mockResolvedValue(undefined),
    });

    render(<NotificationsSettingsPage />);

    const orgSection = screen.getByRole('region', { name: 'Organization notifications' });
    expect(orgSection.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Organization notifications disabled')).toBeTruthy();
  });
});
