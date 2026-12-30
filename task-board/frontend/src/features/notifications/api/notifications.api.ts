import { apiClient } from '../../../lib/api-client';
import type {
  NotificationCategory,
  NotificationRecord,
  OrganizationNotificationSettings,
  PersonalNotificationPreferencesResponse,
  UpdateOrganizationNotificationSettingsInput,
  UpdatePersonalPreferencesInput,
} from '../types/notification.types';

function authHeaders(token?: string | null) {
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export interface AblyTokenResponse {
  configured: boolean;
  clientId: string;
  tokenRequest?: unknown;
}

export interface NotificationsListResponse {
  data: NotificationRecord[];
  unreadCount: number;
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export const notificationsApi = {
  createAblyToken: (token?: string | null) =>
    apiClient.post<AblyTokenResponse>('/notifications/ably-token', undefined, {
      headers: authHeaders(token),
    }),

  list: (token?: string | null, page = 1, limit = 10) =>
    apiClient.get<NotificationsListResponse>(`/notifications?page=${page}&limit=${limit}`, {
      headers: authHeaders(token),
    }),

  markRead: (id: string, token?: string | null) =>
    apiClient.patch<{ unreadCount: number }>(`/notifications/${id}/read`, undefined, {
      headers: authHeaders(token),
    }),

  markAllRead: (token?: string | null) =>
    apiClient.patch<{ unreadCount: number }>('/notifications/read-all', undefined, {
      headers: authHeaders(token),
    }),

  clearAll: (token?: string | null) =>
    apiClient.delete<{ deletedCount: number; unreadCount: number }>('/notifications', {
      headers: authHeaders(token),
    }),

  getPersonalPreferences: (organizationId?: string | null, token?: string | null) => {
    const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : '';
    return apiClient.get<PersonalNotificationPreferencesResponse>(
      `/notifications/preferences${query}`,
      { headers: authHeaders(token) },
    );
  },

  updatePersonalPreferences: (
    input: UpdatePersonalPreferencesInput,
    organizationId?: string | null,
    token?: string | null,
  ) => {
    const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : '';
    return apiClient.put<PersonalNotificationPreferencesResponse>(
      `/notifications/preferences${query}`,
      input,
      { headers: authHeaders(token) },
    );
  },

  pauseNotifications: (
    preset: '1h' | '4h' | 'tomorrow' | 'resume',
    timezone?: string,
    organizationId?: string | null,
    token?: string | null,
  ) => {
    const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : '';
    return apiClient.post<PersonalNotificationPreferencesResponse>(
      `/notifications/preferences/pause${query}`,
      { preset, timezone },
      { headers: authHeaders(token) },
    );
  },

  getOrganizationSettings: (organizationId: string, token?: string | null) =>
    apiClient.get<OrganizationNotificationSettings>(
      `/organizations/${organizationId}/notification-settings`,
      { headers: authHeaders(token) },
    ),

  updateOrganizationSettings: (
    organizationId: string,
    input: UpdateOrganizationNotificationSettingsInput,
    token?: string | null,
  ) =>
    apiClient.put<OrganizationNotificationSettings>(
      `/organizations/${organizationId}/notification-settings`,
      input,
      { headers: authHeaders(token) },
    ),

  sendAnnouncement: (
    organizationId: string,
    input: { title: string; message: string; category?: NotificationCategory },
    token?: string | null,
  ) =>
    apiClient.post<{ message: string; recipientCount: number }>(
      `/organizations/${organizationId}/announcements`,
      input,
      { headers: authHeaders(token) },
    ),
};
