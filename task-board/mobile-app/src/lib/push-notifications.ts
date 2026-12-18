import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { API_BASE_URL } from '../api/client';
import { useAuthStore } from '../store/auth.store';

/** Configure notification behavior globally. */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

/** Request permission and register for push notifications.
 *  Returns the Expo push token (for sending from backend) or null if not available. */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (!Device.isDevice) {
    console.log('Push notifications require a physical device');
    return null;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowCriticalAlerts: false,
      },
      android: {
        channelId: 'default',
        allowSound: true,
        allowVibrate: true,
      },
    });
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Push notification permission not granted');
    return null;
  }

  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) {
      console.warn('EAS projectId not found in app config');
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    return tokenData.data;
  } catch (error) {
    console.error('Failed to get Expo push token:', error);
    return null;
  }
}

/** Save the push token to the backend for this user. */
export async function savePushTokenToBackend(token: string): Promise<void> {
  try {
    const { accessToken } = useAuthStore.getState();
    if (!accessToken) return;

    const res = await fetch(`${API_BASE_URL}/notifications/push-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'X-Mobile-Client': '1',
      },
      body: JSON.stringify({ token, platform: Platform.OS }),
    });
    if (!res.ok) {
      console.warn('Failed to save push token to backend:', await res.text());
    }
  } catch (error) {
    console.error('Error saving push token:', error);
  }
}

/** Set up notification listeners for foreground/background handling. */
export function setupNotificationListeners(): () => void {
  const foregroundSubscription = Notifications.addNotificationReceivedListener(
    (notification) => {
      // Handle notification received while app is in foreground
      console.log('Foreground notification:', notification);
      // Could trigger a local state update or show a custom in-app banner
    }
  );

  const responseSubscription = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      // Handle user tapping on notification (app opened from background/closed)
      console.log('Notification response:', response);
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      if (data?.actionUrl) {
        // Navigate to the relevant screen
        // This requires access to navigation - handled in RootNavigator
      }
    }
  );

  return () => {
    foregroundSubscription.remove();
    responseSubscription.remove();
  };
}

/** Schedule a local notification (for testing or reminders). */
export async function scheduleLocalNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>,
  seconds = 1
): Promise<string> {
  return Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data,
      sound: true,
      priority: Notifications.AndroidNotificationPriority.HIGH,
    },
    trigger: { type: SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, repeats: false },
  });
}

/** Get badge count. */
export async function getBadgeCount(): Promise<number> {
  return Notifications.getBadgeCountAsync();
}

/** Set badge count. */
export async function setBadgeCount(count: number): Promise<void> {
  await Notifications.setBadgeCountAsync(count);
}

/** Clear all notifications. */
export async function clearAllNotifications(): Promise<void> {
  await Notifications.dismissAllNotificationsAsync();
  await setBadgeCount(0);
}