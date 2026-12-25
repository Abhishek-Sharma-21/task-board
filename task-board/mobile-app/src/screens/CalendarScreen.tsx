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
import { Check, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  formatDueShort,
  getPriorityMeta,
  OfflineStatusBanner,
  ScreenHeader,
} from '../components/Common';
import { CalendarSkeleton } from '../components/Skeleton';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AppStackParamList, 'Calendar'>;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function addDays(date: Date, delta: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + delta);
  return next;
}

function getWeekStart(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function CalendarScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    tasks,
    loading,
    refreshing,
    error,
    online,
    pendingTaskEdits,
    loadAll,
    toggleTaskDone,
    revalidateIfStale,
  } = useWorkspaceStore();

  useFocusEffect(
    useCallback(() => {
      void revalidateIfStale();
    }, [revalidateIfStale]),
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [showAllTasks, setShowAllTasks] = useState(false);

  const monthLabel = useMemo(
    () =>
      selectedDate.toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      }),
    [selectedDate],
  );

  const weekDays = useMemo(() => {
    const start = getWeekStart(selectedDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selectedDate]);

  const nextWeekDays = useMemo(
    () => weekDays.map((d) => addDays(d, 7)),
    [weekDays],
  );

  const visibleTasks = useMemo(() => {
    if (showAllTasks) return tasks;
    const matching = tasks.filter((t) => {
      if (!t.dueDate) return false;
      // Parse dueDate and compare only the date part (year/month/day)
      // dueDate from backend is ISO string; normalize both to UTC midnight
      const due = new Date(t.dueDate);
      const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
      const selUtc = Date.UTC(selectedDate.getUTCFullYear(), selectedDate.getUTCMonth(), selectedDate.getUTCDate());
      return dueUtc === selUtc;
    });
    return matching;
  }, [tasks, selectedDate, showAllTasks]);

  // Cold start: tasks not loaded yet — show the calendar/task skeleton
  // instead of flashing "No tasks scheduled for this date."
  if (loading && tasks.length === 0) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <ScreenHeader
          title="Calendar"
          onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        />
        <CalendarSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader
        title="Calendar"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />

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
              accessibilityLabel="Retry loading calendar tasks"
              onPress={() => void loadAll(true)}
            >
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        <View style={styles.calendarCard}>
          <View style={styles.monthRow}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Previous week"
              onPress={() => setSelectedDate((d) => addDays(d, -7))}
              style={styles.monthArrow}
            >
              <ChevronLeft size={19} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.monthTitle}>{monthLabel}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Next week"
              onPress={() => setSelectedDate((d) => addDays(d, 7))}
              style={styles.monthArrow}
            >
              <ChevronRight size={19} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAYS.map((day) => (
              <Text key={day} style={styles.weekdayLabel}>
                {day}
              </Text>
            ))}
          </View>

          <View style={styles.dateRow}>
            {weekDays.map((d) => {
              const active = isSameDay(d, selectedDate);
              return (
                <TouchableOpacity
                  key={d.toISOString()}
                  accessibilityRole="button"
                  accessibilityLabel={d.toLocaleDateString(undefined, {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}
                  accessibilityState={{ selected: active }}
                  style={[styles.dateCell, active && styles.dateCellActive]}
                  onPress={() => {
                    setSelectedDate(d);
                    setShowAllTasks(false);
                  }}
                >
                  <Text style={[styles.dateNum, active && styles.dateNumActive]}>
                    {d.getDate()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[styles.dateRow, { marginTop: 4 }]}>
            {nextWeekDays.map((d) => (
              <TouchableOpacity
                key={d.toISOString()}
                accessibilityRole="button"
                accessibilityLabel={d.toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
                style={styles.dateCell}
                onPress={() => {
                  setSelectedDate(d);
                  setShowAllTasks(false);
                }}
              >
                <Text style={styles.dateNumMuted}>{d.getDate()}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {showAllTasks
              ? 'All Scheduled Tasks'
              : isSameDay(selectedDate, new Date())
                ? "Today's Tasks"
                : `Tasks for ${selectedDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={showAllTasks ? 'Show tasks for selected day' : 'Show all scheduled tasks'}
            onPress={() => setShowAllTasks((s) => !s)}
          >
            <Text style={styles.seeAllText}>
              {showAllTasks ? 'Selected day →' : 'See all →'}
            </Text>
          </TouchableOpacity>
        </View>

        {visibleTasks.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No tasks scheduled for this date.</Text>
          </View>
        ) : (
          <View style={styles.taskList}>
            {visibleTasks.map((task) => {
              const meta = getPriorityMeta(task.priority);
              const done = Boolean(task.completedAt) || task.columnType === 'DONE';
              return (
                <TouchableOpacity
                  key={task.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open task ${task.title}`}
                  activeOpacity={0.82}
                  style={styles.taskCard}
                  onPress={() => navigation.navigate('TaskDetails', { taskId: task.id })}
                >
                  <TouchableOpacity
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${done ? 'Mark incomplete' : 'Mark complete'}: ${task.title}`}
                    accessibilityState={{ checked: done }}
                    onPress={() => toggleTaskDone(task)}
                    style={[styles.radioCircle, done && styles.radioCircleDone]}
                  >
                    {done ? <Check size={12} color="#FFFFFF" /> : null}
                  </TouchableOpacity>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.taskTitle} numberOfLines={1}>
                      {task.title}
                    </Text>
                    <View style={styles.metaRow}>
                      <View style={[styles.dot, { backgroundColor: meta.dotColor }]} />
                      <Text style={[styles.priorityTxt, { color: meta.text }]}>
                        {meta.label}
                      </Text>
                      <Text style={styles.bullet}>•</Text>
                      <Text style={styles.dueTxt}>{formatDueShort(task.dueDate)}</Text>
                    </View>
                  </View>
                  <ChevronRight size={18} color={colors.textMuted} />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  scrollBody: {
    paddingHorizontal: 18,
    paddingBottom: 28,
  },
  errorCard: {
    marginBottom: 12,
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
  calendarCard: {
    marginTop: 4,
    backgroundColor: c.surface,
    borderRadius: RADIUS.lg,
    paddingVertical: 14,
    paddingHorizontal: 12,
    ...CARD_SHADOW,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 6,
  },
  monthArrow: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: c.text,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  weekdayLabel: {
    width: 38,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '500',
    color: c.textSecondary,
  },
  dateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dateCell: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCellActive: {
    backgroundColor: c.primary,
  },
  dateNum: {
    fontSize: 14,
    fontWeight: '700',
    color: c.text,
  },
  dateNumActive: {
    color: '#FFFFFF',
  },
  dateNumMuted: {
    fontSize: 13,
    fontWeight: '500',
    color: '#B5BACD',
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
    borderColor: '#CBD2E1',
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
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  priorityTxt: {
    fontSize: 12,
    fontWeight: '600',
  },
  bullet: {
    fontSize: 12,
    color: c.textMuted,
  },
  dueTxt: {
    fontSize: 12,
    color: c.textSecondary,
  },
  emptyCard: {
    backgroundColor: c.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    alignItems: 'center',
    ...CARD_SHADOW,
  },
  emptyText: {
    fontSize: 13,
    color: c.textSecondary,
  },
  });
}
