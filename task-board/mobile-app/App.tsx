import React, { useEffect, useRef } from 'react';
import { AppState, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { RootNavigator } from './src/navigation/RootNavigator';
import { AppBootstrapSkeleton } from './src/components/Skeleton';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { useAuthStore } from './src/store/auth.store';
import { useWorkspaceStore } from './src/store/workspace.store';
import { useSummaryCacheStore, WorkspaceSummaryCache } from './src/lib/swr-cache';
import { configureNotifications, registerForPushNotificationsAsync, savePushTokenToBackend, setupNotificationListeners } from './src/lib/push-notifications';

function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

// Check if we have a cached workspace summary for the active workspace.
function useCachedWorkspaceReady(): boolean {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const cache = useSummaryCacheStore((s) => s.getAllEntries());
  if (!activeWorkspaceId) return false;
  const entry = cache[`workspace-summary:${activeWorkspaceId}`] as
    | { data: { dashboard: unknown } }
    | undefined;
  return Boolean(entry?.data?.dashboard);
}

export default function App() {
  const hydrated = useAuthStore((s) => s.hydrated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const hydrate = useAuthStore((s) => s.hydrate);
  const loadAll = useWorkspaceStore((s) => s.loadAll);
  const connectNotificationsRealtime = useWorkspaceStore((s) => s.connectNotificationsRealtime);
  const hydrateAppearanceTheme = useWorkspaceStore((s) => s.hydrateAppearanceTheme);
  const cachedReady = useCachedWorkspaceReady();
  const hasMountedRef = useRef(false);
  const notificationListenerRef = useRef<(() => void) | null>(null);

  // Configure notifications globally
  useEffect(() => {
    configureNotifications();
  }, []);

  // Handle notification clicks when app is launched from a notification
  useEffect(() => {
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response?.notification.request.content.data?.actionUrl) {
        // Navigation handled by RootNavigator via deep linking
        Linking.openURL(response.notification.request.content.data.actionUrl as string);
      }
    });
  }, []);

  useEffect(() => {
    hydrate();
    void hydrateAppearanceTheme();
  }, [hydrate, hydrateAppearanceTheme]);

  useEffect(() => {
    if (hydrated && accessToken && user) {
      if (hasMountedRef.current && cachedReady) {
        // Cached workspace data exists; render immediately, revalidate in background.
        void loadAll(false, { silent: true });
      } else {
        hasMountedRef.current = true;
        loadAll();
      }
      void connectNotificationsRealtime(user.id);

      // Register for push notifications on first login
      registerForPushNotificationsAsync().then((token) => {
        if (token) {
          savePushTokenToBackend(token);
        }
      });

      // Set up notification listeners
      notificationListenerRef.current = setupNotificationListeners();
    }
  }, [hydrated, accessToken, user, loadAll, connectNotificationsRealtime, cachedReady]);

  // SWR: returning to the foreground quietly revalidates stale workspace
  // data in the background (cached UI stays on screen, no skeletons).
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && useAuthStore.getState().accessToken) {
        void useWorkspaceStore.getState().revalidateIfStale();
      }
    });
    return () => subscription.remove();
  }, []);

  // Forced logout (refresh token rejected): drop cached workspace data and
  // SWR entries so the next login starts clean.
  useEffect(() => {
    if (hydrated && !accessToken) {
      useWorkspaceStore.getState().reset();
      notificationListenerRef.current?.();
      notificationListenerRef.current = null;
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
