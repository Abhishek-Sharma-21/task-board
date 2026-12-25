import React, { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import {
  navigateToNotification,
  RootNavigator,
} from './src/navigation/RootNavigator';
import { AppBootstrapSkeleton } from './src/components/Skeleton';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { useAuthStore } from './src/store/auth.store';
import { useWorkspaceStore } from './src/store/workspace.store';
import { syncTaskDueDateReminders } from './src/lib/task-reminders';
import { configureNotifications, registerForPushNotificationsAsync, savePushTokenToBackend, setupNotificationListeners } from './src/lib/push-notifications';

function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

// Check if we have a cached workspace summary for the active workspace.
export default function App() {
  const hydrated = useAuthStore((s) => s.hydrated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const hydrate = useAuthStore((s) => s.hydrate);
  const loadAll = useWorkspaceStore((s) => s.loadAll);
  const hydrateOfflineCache = useWorkspaceStore((s) => s.hydrateOfflineCache);
  const connectNotificationsRealtime = useWorkspaceStore((s) => s.connectNotificationsRealtime);
  const hydrateAppearanceTheme = useWorkspaceStore((s) => s.hydrateAppearanceTheme);
  const tasks = useWorkspaceStore((s) => s.tasks);
  const dueDateRemindersEnabled = useWorkspaceStore((s) => s.dueDateRemindersEnabled);
  const offlineHydratedUserId = useWorkspaceStore((s) => s.offlineHydratedUserId);
  const setOnline = useWorkspaceStore((s) => s.setOnline);
  const flushQueuedTaskEdits = useWorkspaceStore((s) => s.flushQueuedTaskEdits);
  const startedUserIdRef = useRef<string | null>(null);

  // Configure notifications globally
  useEffect(() => {
    configureNotifications();
  }, []);

  useEffect(() => {
    hydrate();
    void hydrateAppearanceTheme();
  }, [hydrate, hydrateAppearanceTheme]);

  useEffect(() => {
    if (!hydrated || !accessToken || !user) {
      if (!accessToken) startedUserIdRef.current = null;
      return;
    }
    if (startedUserIdRef.current === user.id) return;
    startedUserIdRef.current = user.id;
    let active = true;
    void (async () => {
      await hydrateOfflineCache(user.id);
      if (!active) return;
      const hasCachedWorkspace = useWorkspaceStore.getState().lastLoadedAt !== null;
      await loadAll(false, { silent: hasCachedWorkspace });
      if (!active) return;
      void flushQueuedTaskEdits();
      void connectNotificationsRealtime(user.id);
      void registerForPushNotificationsAsync().then((token) => {
        if (token && active) void savePushTokenToBackend(token);
      });
    })();
    return () => {
      active = false;
    };
  }, [hydrated, accessToken, user?.id, hydrateOfflineCache, loadAll, connectNotificationsRealtime]);

  useEffect(() => {
    let active = true;
    void Network.getNetworkStateAsync()
      .then((state) => {
        if (!active) return;
        const online = state.isConnected !== false && state.isInternetReachable !== false;
        setOnline(online);
        if (online) void flushQueuedTaskEdits();
      })
      .catch((error: unknown) => {
        useWorkspaceStore.getState().setOnline(false);
        useWorkspaceStore.setState({
          error: `Could not check network status: ${
            error instanceof Error ? error.message : 'network state unavailable'
          }`,
        });
      });
    const subscription = Network.addNetworkStateListener((state) => {
      const online = state.isConnected !== false && state.isInternetReachable !== false;
      setOnline(online);
      if (online) void flushQueuedTaskEdits();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [setOnline, flushQueuedTaskEdits]);

  useEffect(() => {
    if (!user || offlineHydratedUserId !== user.id) return;
    void syncTaskDueDateReminders(tasks, dueDateRemindersEnabled).catch((error: unknown) => {
      useWorkspaceStore.setState({
        error: `Could not update task reminders: ${
          error instanceof Error ? error.message : 'notification scheduling failed'
        }`,
      });
    });
  }, [tasks, dueDateRemindersEnabled, offlineHydratedUserId, user?.id]);

  useEffect(() => {
    if (!hydrated || !accessToken || !user) return;

    let active = true;
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!active || !response) return;
      navigateToNotification(
        response.notification.request.content.data as Record<string, unknown>,
      );
      void Notifications.clearLastNotificationResponseAsync();
    });

    const cleanup = setupNotificationListeners(navigateToNotification);
    return () => {
      active = false;
      cleanup();
    };
  }, [hydrated, accessToken, user?.id]);

  // SWR: returning to the foreground quietly revalidates stale workspace
  // data in the background (cached UI stays on screen, no skeletons).
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && useAuthStore.getState().accessToken) {
        void useWorkspaceStore.getState().revalidateIfStale();
        void useWorkspaceStore.getState().flushQueuedTaskEdits();
      }
    });
    return () => subscription.remove();
  }, []);

  // Forced logout (refresh token rejected): drop cached workspace data and
  // SWR entries so the next login starts clean.
  useEffect(() => {
    if (hydrated && !accessToken) {
      useWorkspaceStore.getState().reset();
    }
  }, [hydrated, accessToken]);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ThemedStatusBar />
        {!hydrated ? <AppBootstrapSkeleton /> : <RootNavigator />}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
