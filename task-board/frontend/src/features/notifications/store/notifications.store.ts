import {
  createClient,
  type PubSubClient,
  type TokenRequest,
} from '@ably/pubsub-device';
import { create } from 'zustand';
import { toast } from '../../../store/toast.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { notificationsApi } from '../api/notifications.api';
import type {
  NotificationRecord,
  OrganizationNotificationSettings,
  PersonalNotificationPreferencesResponse,
  UpdateOrganizationNotificationSettingsInput,
  UpdatePersonalPreferencesInput,
} from '../types/notification.types';

interface NotificationsState {
  items: NotificationRecord[];
  unreadCount: number;
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  loading: boolean;
  ablyConnected: boolean;
  ablyConfigured: boolean | null;
  preferences: PersonalNotificationPreferencesResponse | null;
  preferencesLoading: boolean;
  savingPreferences: boolean;
  orgSettings: OrganizationNotificationSettings | null;
  orgSettingsLoading: boolean;
  savingOrgSettings: boolean;
  error: string | null;

  fetchNotifications: (page?: number, limit?: number) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  fetchPersonalPreferences: (organizationId?: string | null) => Promise<void>;
  updatePersonalPreferences: (
    input: UpdatePersonalPreferencesInput,
    organizationId?: string | null,
  ) => Promise<PersonalNotificationPreferencesResponse | null>;
  pauseNotifications: (
    preset: '1h' | '4h' | 'tomorrow' | 'resume',
    organizationId?: string | null,
  ) => Promise<PersonalNotificationPreferencesResponse | null>;
  fetchOrganizationSettings: (organizationId: string) => Promise<void>;
  updateOrganizationSettings: (
    organizationId: string,
    input: UpdateOrganizationNotificationSettingsInput,
  ) => Promise<OrganizationNotificationSettings | null>;
  sendAnnouncement: (
    organizationId: string,
    input: { title: string; message: string },
  ) => Promise<boolean>;
  connectRealtime: (userId: string) => Promise<void>;
  disconnectRealtime: () => void;
  reset: () => void;
}

const token = () => useAuthStore.getState().accessToken;
const message = (err: unknown, fallback: string) =>
  err instanceof Error ? err.message : fallback;

let realtimeClient: PubSubClient | null = null;
let subscribedUserId: string | null = null;

function teardownRealtime() {
  if (realtimeClient) {
    try {
      realtimeClient.close();
    } catch {
      // ignore close errors
    }
    realtimeClient = null;
  }
  subscribedUserId = null;
}

export const useNotificationsStore = create<NotificationsState>((set, get) => ({
  items: [],
  unreadCount: 0,
  pagination: { total: 0, page: 1, limit: 10, totalPages: 1 },
  loading: false,
  ablyConnected: false,
  ablyConfigured: null,
  preferences: null,
  preferencesLoading: false,
  savingPreferences: false,
  orgSettings: null,
  orgSettingsLoading: false,
  savingOrgSettings: false,
  error: null,

  fetchNotifications: async (page = 1, limit = 10) => {
    if (!token()) return;
    set({ loading: true, error: null });
    try {
      const res = await notificationsApi.list(token(), page, limit);
      set({
        items: res.data,
        unreadCount: res.unreadCount,
        pagination: res.pagination ?? {
          total: res.data.length,
          page,
          limit,
          totalPages: 1,
        },
        loading: false,
      });
    } catch (err) {
      set({ loading: false, error: message(err, 'Failed to load notifications') });
    }
  },

  markAsRead: async (id) => {
    const prev = get().items;
    const prevUnread = get().unreadCount;
    const target = prev.find((n) => n.id === id);
    if (target && !target.isRead) {
      set((s) => ({
        items: s.items.map((n) =>
          n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n,
        ),
        unreadCount: Math.max(0, s.unreadCount - 1),
      }));
    }
    try {
      const res = await notificationsApi.markRead(id, token());
      set({ unreadCount: res.unreadCount });
    } catch {
      set({ items: prev, unreadCount: prevUnread });
    }
  },

  markAllAsRead: async () => {
    const prev = get().items;
    const prevUnread = get().unreadCount;
    set((s) => ({
      items: s.items.map((n) => ({
        ...n,
        isRead: true,
        readAt: n.readAt ?? new Date().toISOString(),
      })),
      unreadCount: 0,
    }));
    try {
      await notificationsApi.markAllRead(token());
      toast.info('All notifications marked as read');
    } catch (err) {
      set({ items: prev, unreadCount: prevUnread });
      toast.error('Failed to mark notifications as read', message(err, 'Request failed'));
    }
  },

  clearAllNotifications: async () => {
    const prev = get().items;
    const prevUnread = get().unreadCount;
    const prevPagination = get().pagination;
    set((s) => ({
      items: [],
      unreadCount: 0,
      pagination: { ...s.pagination, total: 0, page: 1, totalPages: 1 },
    }));
    try {
      await notificationsApi.clearAll(token());
      toast.info('All notifications cleared');
    } catch (err) {
      set({
        items: prev,
        unreadCount: prevUnread,
        pagination: prevPagination,
      });
      toast.error('Failed to clear notifications', message(err, 'Request failed'));
    }
  },

  fetchPersonalPreferences: async (organizationId) => {
    if (!token()) return;
    set({ preferencesLoading: true, error: null });
    try {
      const prefs = await notificationsApi.getPersonalPreferences(organizationId, token());
      set({ preferences: prefs, preferencesLoading: false });
    } catch (err) {
      set({
        preferencesLoading: false,
        error: message(err, 'Failed to load notification preferences'),
      });
    }
  },

  updatePersonalPreferences: async (input, organizationId) => {
    set({ savingPreferences: true, error: null });
    try {
      const updated = await notificationsApi.updatePersonalPreferences(
        input,
        organizationId,
        token(),
      );
      set({ preferences: updated, savingPreferences: false });
      toast.success('Notification preferences saved');
      return updated;
    } catch (err) {
      const errMsg = message(err, 'Failed to save notification preferences');
      set({ savingPreferences: false, error: errMsg });
      toast.error('Could not save preferences', errMsg);
      return null;
    }
  },

  pauseNotifications: async (preset, organizationId) => {
    set({ savingPreferences: true, error: null });
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const updated = await notificationsApi.pauseNotifications(
        preset,
        tz,
        organizationId,
        token(),
      );
      set({ preferences: updated, savingPreferences: false });
      toast.info(
        preset === 'resume' ? 'Notifications resumed' : 'Do Not Disturb paused notifications',
      );
      return updated;
    } catch (err) {
      const errMsg = message(err, 'Failed to update pause state');
      set({ savingPreferences: false, error: errMsg });
      toast.error('Failed to update DND pause', errMsg);
      return null;
    }
  },

  fetchOrganizationSettings: async (organizationId) => {
    if (!token()) return;
    set({ orgSettingsLoading: true, error: null });
    try {
      const settings = await notificationsApi.getOrganizationSettings(organizationId, token());
      set({ orgSettings: settings, orgSettingsLoading: false });
    } catch (err) {
      set({
        orgSettingsLoading: false,
        error: message(err, 'Failed to load organization notification settings'),
      });
    }
  },

  updateOrganizationSettings: async (organizationId, input) => {
    set({ savingOrgSettings: true, error: null });
    try {
      const updated = await notificationsApi.updateOrganizationSettings(
        organizationId,
        input,
        token(),
      );
      set({ orgSettings: updated, savingOrgSettings: false });
      toast.success('Organization notification rules updated');
      return updated;
    } catch (err) {
      const errMsg = message(err, 'Failed to update organization notification rules');
      set({ savingOrgSettings: false, error: errMsg });
      toast.error('Could not update organization settings', errMsg);
      return null;
    }
  },

  sendAnnouncement: async (organizationId, input) => {
    set({ savingOrgSettings: true, error: null });
    try {
      const res = await notificationsApi.sendAnnouncement(organizationId, input, token());
      set({ savingOrgSettings: false });
      toast.success(
        'Announcement sent',
        `Delivered to ${res.recipientCount} member${res.recipientCount === 1 ? '' : 's'}`,
      );
      return true;
    } catch (err) {
      const errMsg = message(err, 'Failed to send announcement');
      set({ savingOrgSettings: false, error: errMsg });
      toast.error('Failed to send announcement', errMsg);
      return false;
    }
  },

  connectRealtime: async (userId) => {
    if (!userId || !token()) return;
    if (subscribedUserId === userId && realtimeClient) return;

    teardownRealtime();
    subscribedUserId = userId;

    try {
      const probe = await notificationsApi.createAblyToken(token());
      if (!probe.configured || !probe.tokenRequest) {
        set({ ablyConfigured: false, ablyConnected: false });
        return;
      }

      set({ ablyConfigured: true });

      const client = createClient({
        clientId: userId,
        authCallback: async (_tokenParams, callback) => {
          try {
            const res = await notificationsApi.createAblyToken(token());
            if (!res.tokenRequest) {
              callback('Ably token unavailable', null);
              return;
            }
            callback(null, res.tokenRequest as TokenRequest);
          } catch (err) {
            callback(err instanceof Error ? err.message : 'Ably auth failed', null);
          }
        },
      });

      realtimeClient = client;

      client.connection.on('connected', () => {
        set({ ablyConnected: true });
      });
      client.connection.on('disconnected', () => {
        set({ ablyConnected: false });
      });
      client.connection.on('closed', () => {
        set({ ablyConnected: false });
      });

      const channel = client.channels.get(`user:${userId}:notifications`);
      await channel.subscribe('notification', (msg) => {
        const data = msg.data as
          | {
              notification?: NotificationRecord;
              unreadCount?: number;
              suppressToast?: boolean;
            }
          | undefined;
        if (!data?.notification) return;

        const incoming = data.notification;
        set((s) => {
          const exists = s.items.some((i) => i.id === incoming.id);
          const nextTotal = s.pagination.total + (exists ? 0 : 1);
          const pageLimit = s.pagination.limit || 10;
          return {
            items:
              s.pagination.page === 1
                ? exists
                  ? s.items
                  : [incoming, ...s.items].slice(0, pageLimit)
                : s.items,
            pagination: {
              ...s.pagination,
              total: nextTotal,
              totalPages: Math.max(1, Math.ceil(nextTotal / pageLimit)),
            },
            unreadCount:
              typeof data.unreadCount === 'number'
                ? data.unreadCount
                : s.unreadCount + (exists ? 0 : 1),
          };
        });

        if (!data.suppressToast) {
          toast.info(incoming.title, incoming.message);
        }
      });
    } catch {
      set({ ablyConnected: false });
    }
  },

  disconnectRealtime: () => {
    teardownRealtime();
    set({ ablyConnected: false });
  },

  reset: () => {
    teardownRealtime();
    set({
      items: [],
      unreadCount: 0,
      pagination: { total: 0, page: 1, limit: 10, totalPages: 1 },
      loading: false,
      ablyConnected: false,
      ablyConfigured: null,
      preferences: null,
      preferencesLoading: false,
      savingPreferences: false,
      orgSettings: null,
      orgSettingsLoading: false,
      savingOrgSettings: false,
      error: null,
    });
  },
}));
