import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Bell,
  CheckSquare,
  CheckCheck,
  MessageSquare,
  RefreshCw,
  Settings,
  Trash2,
  UserCheck,
} from 'lucide-react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { formatRelativeTime } from '../components/Common';
import { NotificationsListSkeleton } from '../components/Skeleton';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';
import type { NotificationItem } from '../types/models';

type NotifTab = 'All' | 'Unread';

function getCategoryVisual(category: string) {
  const c = category.toLowerCase();
  if (c.includes('comment') || c.includes('mention')) {
    return { bg: '#FFF4E5', color: '#F59E0B', Icon: MessageSquare };
  }
  if (c.includes('milestone') || c.includes('member') || c.includes('complete')) {
    return { bg: '#E7F8EE', color: '#10B981', Icon: CheckSquare };
  }
  if (c.includes('assign') || c.includes('invite')) {
    return { bg: '#EBF2FF', color: '#3B82F6', Icon: UserCheck };
  }
  if (c.includes('update') || c.includes('status')) {
    return { bg: '#EEEDFB', color: '#4F46E5', Icon: RefreshCw };
  }
  return { bg: '#EEEDFB', color: '#4F46E5', Icon: Bell };
}

export function NotificationsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const {
    notifications,
    unreadCount,
    loading,
    refreshing,
    loadAll,
    markNotificationRead,
    markAllNotificationsRead,
    clearAllNotifications,
    revalidateIfStale,
  } = useWorkspaceStore();

  useFocusEffect(
    useCallback(() => {
      void revalidateIfStale();
    }, [revalidateIfStale]),
  );

  const handleNotificationPress = useCallback(
    (item: NotificationItem) => {
      // Mark as read
      void markNotificationRead(item.id);

      const metadata = (item as unknown as { metadata?: Record<string, unknown> | null })
        .metadata as Record<string, unknown> | null;
      const projectId = metadata?.projectId as string | undefined;
      const taskId = metadata?.taskId as string | undefined;
      const actionUrl = metadata?.actionUrl as string | undefined;

      // Deep-link via actionUrl (e.g. /projects/abc/tasks/def)
      if (actionUrl) {
        const taskMatch = String(actionUrl).match(/^\/projects\/([^/]+)\/tasks\/([^/]+)$/);
        if (taskMatch) {
          navigation.navigate('TaskDetails', { taskId: taskMatch[2] });
          return;
        }
        const projectMatch = String(actionUrl).match(/^\/projects\/([^/]+)$/);
        if (projectMatch) {
          navigation.navigate('ProjectDetails', { projectId: projectMatch[1] });
          return;
        }
      }

      if (taskId) {
        navigation.navigate('TaskDetails', { taskId });
        return;
      }

      if (projectId) {
        navigation.navigate('ProjectDetails', { projectId });
        return;
      }
    },
    [navigation, markNotificationRead],
  );

  const [tab, setTab] = useState<NotifTab>('All');

  const items = useMemo(() => {
    if (tab === 'Unread') {
      return notifications.filter((n) => !n.readAt);
    }
    return notifications;
  }, [notifications, tab]);

  const renderItem = ({ item }: { item: NotificationItem }) => {
    const { bg, color, Icon } = getCategoryVisual(item.category || '');
    const isUnread = !item.readAt;

    return (
      <TouchableOpacity
        activeOpacity={0.82}
        style={styles.card}
        onPress={() => handleNotificationPress(item)}
      >
        <View style={[styles.iconCircle, { backgroundColor: bg }]}>
          <Icon size={20} color={color} />
        </View>

        <View style={{ flex: 1 }}>
          <Text style={styles.notifTitle} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.notifBody} numberOfLines={2}>
            {item.message}
          </Text>
          <Text style={styles.notifTime}>{formatRelativeTime(item.createdAt)}</Text>
        </View>

        {isUnread ? <View style={styles.unreadDot} /> : null}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Notifications</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => navigation.navigate('Settings')}
            style={styles.gearBtn}
          >
            <Settings size={21} color={colors.text} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.filterBar}>
        <View style={styles.filterPills}>
          {(['All', 'Unread'] as NotifTab[]).map((t) => {
            const active = tab === t;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => setTab(t)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {t}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

      </View>

      {notifications.length > 0 ? (
        <View style={styles.bulkActions}>
          <TouchableOpacity
            onPress={() => void markAllNotificationsRead()}
            disabled={unreadCount === 0}
            style={[styles.bulkActionButton, unreadCount === 0 && styles.bulkActionDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Mark all notifications as read"
          >
            <CheckCheck size={16} color={unreadCount === 0 ? colors.textMuted : colors.primary} />
            <Text style={[styles.bulkActionText, unreadCount === 0 && styles.bulkActionTextDisabled]}>Mark all read</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => void clearAllNotifications()}
            style={styles.bulkActionButton}
            accessibilityRole="button"
            accessibilityLabel="Clear all notifications"
          >
            <Trash2 size={16} color={colors.danger} />
            <Text style={[styles.bulkActionText, { color: colors.danger }]}>Clear all</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {loading && notifications.length === 0 ? (
        <View style={{ flex: 1 }}>
          <NotificationsListSkeleton count={5} />
        </View>
      ) : (
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listBody}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadAll(true)} />
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No notifications</Text>
            <Text style={styles.emptySub}>
              {tab === 'Unread'
                ? 'You have read all notifications.'
                : 'Workspace activity and task updates will show up here.'}
            </Text>
          </View>
        }
      />
      )}
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  header: {
    height: 56,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: c.text,
  },
  gearBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBar: {
    paddingHorizontal: 18,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterPills: {
    flexDirection: 'row',
    gap: 10,
  },
  pill: {
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  pillActive: {
    backgroundColor: c.primary,
    borderColor: c.primary,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.textSecondary,
  },
  pillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: c.primary,
  },
  bulkActions: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  bulkActionButton: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bulkActionDisabled: {
    opacity: 0.55,
  },
  bulkActionText: {
    color: c.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  bulkActionTextDisabled: {
    color: c.textMuted,
  },
  listBody: {
    paddingHorizontal: 18,
    paddingBottom: 26,
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: c.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    gap: 12,
    ...CARD_SHADOW,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: c.text,
  },
  notifBody: {
    marginTop: 2,
    fontSize: 13,
    color: c.textSecondary,
    lineHeight: 18,
  },
  notifTime: {
    marginTop: 5,
    fontSize: 11,
    color: c.textMuted,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: c.primary,
    marginTop: 6,
  },
  emptyCard: {
    backgroundColor: c.surface,
    borderRadius: RADIUS.lg,
    padding: 24,
    alignItems: 'center',
    marginTop: 10,
    ...CARD_SHADOW,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: c.text,
  },
  emptySub: {
    marginTop: 4,
    fontSize: 13,
    color: c.textSecondary,
    textAlign: 'center',
  },
  });
}
