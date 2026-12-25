import React, { useCallback, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FolderKanban,
  Loader,
  Menu,
} from 'lucide-react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AvatarCircle,
  formatDueShort,
  getPriorityMeta,
  OfflineStatusBanner,
} from '../components/Common';
import { HomeSkeleton } from '../components/Skeleton';
import { WorkspaceSwitcherModal } from '../components/WorkspaceSwitcherModal';
import { useAuthStore } from '../store/auth.store';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';

export function HomeScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const user = useAuthStore((s) => s.user);
  const {
    tasks,
    unreadCount,
    loading,
    refreshing,
    error,
    online,
    pendingTaskEdits,
    loadAll,
    toggleTaskDone,
    revalidateIfStale,
  } = useWorkspaceStore();

  // SWR: cached store data renders instantly; focus quietly revalidates
  // in the background when the last successful load is stale.
  useFocusEffect(
    useCallback(() => {
      void revalidateIfStale();
    }, [revalidateIfStale]),
  );

  const [switcherOpen, setSwitcherOpen] = useState(false);

  const firstName = useMemo(() => {
    const raw = user?.name?.trim();
    if (!raw) return 'Alex';
    return raw.split(/\s+/)[0];
  }, [user?.name]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => Boolean(t.completedAt) || t.columnType === 'DONE').length;
    const inProgress = tasks.filter(
      (t) => !t.completedAt && (t.columnType === 'IN_PROGRESS' || t.columnType === 'REVIEW'),
    ).length;
    const pending = Math.max(0, total - completed - inProgress);
    return { total, pending, inProgress, completed };
  }, [tasks]);

  const upcomingTasks = useMemo(() => {
    return [...tasks]
      .filter((t) => !t.completedAt && t.columnType !== 'DONE')
      .sort((a, b) => {
        if (a.dueDate && b.dueDate) {
          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        }
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return 0;
      })
      .slice(0, 10);
  }, [tasks]);

  // Initial load only (not pull-to-refresh): show a skeleton matching the
  // loaded layout instead of flashing zero stats / "All caught up!".
  if (loading && tasks.length === 0) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HomeSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Open workspace switcher"
          onPress={() => setSwitcherOpen(true)}
          style={styles.menuBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Menu size={23} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.topRight}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open calendar"
            onPress={() => navigation.navigate('Calendar')}
            style={styles.calendarBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Calendar size={22} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            onPress={() => navigation.navigate('MainTabs', { screen: 'Notifications' })}
            style={styles.bellBtn}
          >
            <Bell size={22} color={colors.text} />
            {unreadCount > 0 ? <View style={styles.bellDot} /> : null}
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            onPress={() => navigation.navigate('MainTabs', { screen: 'Profile' })}
          >
            <AvatarCircle name={user?.name || 'Alex Johnson'} seed={user?.id} size={34} />
          </TouchableOpacity>
        </View>
      </View>

      <OfflineStatusBanner online={online} pendingTaskEdits={pendingTaskEdits} />

      <ScrollView
        contentContainerStyle={styles.scrollBody}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadAll(true)} />
        }
      >
        {error ? (
          <View style={styles.errorCard} accessibilityRole="alert">
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Retry loading workspace data"
              onPress={() => void loadAll(true)}
            >
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        <Text style={styles.greeting}>Hello, {firstName}!</Text>
        <Text style={styles.subGreeting}>Let&apos;s get things done today 🚀</Text>

        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <View style={[styles.statIconBox, { backgroundColor: colors.successSoft }]}>
              <FolderKanban size={18} color={colors.success} />
            </View>
            <Text style={styles.statValue}>{stats.total}</Text>
            <Text style={styles.statLabel}>Total Tasks</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconBox, { backgroundColor: colors.warningSoft }]}>
              <Clock size={18} color={colors.warning} />
            </View>
            <Text style={styles.statValue}>{stats.pending}</Text>
            <Text style={styles.statLabel}>Pending</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconBox, { backgroundColor: colors.infoSoft }]}>
              <Loader size={18} color={colors.info} />
            </View>
            <Text style={styles.statValue}>{stats.inProgress}</Text>
            <Text style={styles.statLabel}>In Progress</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconBox, { backgroundColor: colors.successSoft }]}>
              <CheckCircle2 size={18} color={colors.success} />
            </View>
            <Text style={styles.statValue}>{stats.completed}</Text>
            <Text style={styles.statLabel}>Completed</Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Upcoming Tasks</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="View all scheduled tasks"
            onPress={() => navigation.navigate('Calendar')}
          >
            <Text style={styles.seeAllText}>See all →</Text>
          </TouchableOpacity>
        </View>

        {upcomingTasks.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>All caught up!</Text>
            <Text style={styles.emptySub}>
              Open a project from the Projects tab to add a task to its board.
            </Text>
          </View>
        ) : (
          <View style={styles.taskList}>
            {upcomingTasks.map((task) => {
              const pMeta = getPriorityMeta(task.priority);
              const done = Boolean(task.completedAt) || task.columnType === 'DONE';
              return (
                <TouchableOpacity
                  key={task.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open task ${task.title}`}
                  activeOpacity={0.8}
                  style={styles.taskCard}
                  onPress={() => navigation.navigate('TaskDetails', { taskId: task.id })}
                >
                  <TouchableOpacity
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${done ? 'Mark incomplete' : 'Mark complete'}: ${task.title}`}
                    accessibilityState={{ checked: done }}
                    onPress={() => toggleTaskDone(task)}
                    style={[styles.radioCircle, done && styles.radioCircleDone]}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {done ? <Check size={12} color="#FFFFFF" /> : null}
                  </TouchableOpacity>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.taskTitle} numberOfLines={1}>
                      {task.title}
                    </Text>
                    <View style={styles.taskMetaRow}>
                      <Text style={styles.dueText}>{formatDueShort(task.dueDate)}</Text>
                      <View style={[styles.dot, { backgroundColor: pMeta.dotColor }]} />
                      <Text style={[styles.priorityText, { color: pMeta.text }]}>
                        {pMeta.label}
                      </Text>
                    </View>
                  </View>

                  <ChevronRight size={18} color={colors.textMuted} />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      <WorkspaceSwitcherModal visible={switcherOpen} onClose={() => setSwitcherOpen(false)} />
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: c.background,
    },
    topBar: {
      height: 52,
      paddingHorizontal: 18,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    menuBtn: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    topRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    bellBtn: {
      position: 'relative',
      padding: 4,
    },
    calendarBtn: {
      padding: 4,
    },
    bellDot: {
      position: 'absolute',
      top: 4,
      right: 4,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: c.danger,
    },
    scrollBody: {
      paddingHorizontal: 18,
      paddingBottom: 26,
    },
    errorCard: {
      marginBottom: 14,
      padding: 14,
      borderRadius: RADIUS.md,
      backgroundColor: c.dangerSoft,
      gap: 8,
    },
    errorText: {
      color: c.danger,
      fontSize: 13,
    },
    retryText: {
      color: c.primary,
      fontWeight: '700',
      fontSize: 13,
    },
    greeting: {
      marginTop: 4,
      fontSize: 25,
      fontWeight: '800',
      color: c.text,
    },
    subGreeting: {
      marginTop: 4,
      fontSize: 14,
      color: c.textSecondary,
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
      marginTop: 18,
    },
    statCard: {
      width: '48%',
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      padding: 14,
      ...CARD_SHADOW,
    },
    statIconBox: {
      width: 32,
      height: 32,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statValue: {
      marginTop: 10,
      fontSize: 22,
      fontWeight: '800',
      color: c.text,
    },
    statLabel: {
      marginTop: 2,
      fontSize: 12,
      fontWeight: '500',
      color: c.textSecondary,
    },
    sectionHeader: {
      marginTop: 22,
      marginBottom: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: c.text,
    },
    seeAllText: {
      fontSize: 13,
      fontWeight: '600',
      color: c.primary,
    },
    taskList: {
      gap: 10,
    },
    taskCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      paddingHorizontal: 14,
      paddingVertical: 13,
      gap: 12,
      ...CARD_SHADOW,
    },
    radioCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.7,
      borderColor: c.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioCircleDone: {
      backgroundColor: c.primary,
      borderColor: c.primary,
    },
    taskTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: c.text,
    },
    taskMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 4,
    },
    dueText: {
      fontSize: 12,
      color: c.textSecondary,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    priorityText: {
      fontSize: 12,
      fontWeight: '600',
    },
    emptyCard: {
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      padding: 20,
      alignItems: 'center',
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
