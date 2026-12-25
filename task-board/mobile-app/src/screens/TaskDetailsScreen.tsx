import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Calendar,
  Flag,
  Folder,
  MoreVertical,
  User as UserIcon,
} from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  AvatarCircle,
  formatDueShort,
  getPriorityMeta,
  InputField,
  OfflineStatusBanner,
  PrimaryButton,
  ScreenHeader,
} from '../components/Common';
import { TaskDetailsSkeleton } from '../components/Skeleton';
import { useAuthStore } from '../store/auth.store';
import { readOfflineTask } from '../lib/offline-storage';
import { useWorkspaceStore } from '../store/workspace.store';
import { RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';
import type { BoardColumn, TaskItem, TaskPriority } from '../types/models';

const PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

type Props = NativeStackScreenProps<AppStackParamList, 'TaskDetails'>;

export function TaskDetailsScreen({ navigation, route }: Props) {
  const { taskId } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const user = useAuthStore((s) => s.user);
  const {
    tasks,
    projects,
    loading,
    online,
    pendingTaskEdits,
    getTaskBoardColumns,
    updateTask,
    deleteTask,
  } = useWorkspaceStore();

  const [offlineTask, setOfflineTask] = useState<TaskItem | null>(null);
  const task = useMemo(
    () => tasks.find((t) => t.id === taskId) ?? offlineTask ?? undefined,
    [tasks, taskId, offlineTask],
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuLoading, setMenuLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [columns, setColumns] = useState<BoardColumn[]>([]);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftPriority, setDraftPriority] = useState<TaskPriority>('Medium');
  const [draftColumnId, setDraftColumnId] = useState('');
  const [draftDueDate, setDraftDueDate] = useState('');

  useEffect(() => {
    if (task || online || !user?.id) return;
    let active = true;
    void readOfflineTask(user.id, taskId)
      .then((cachedTask) => {
        if (!active || !cachedTask) return;
        setOfflineTask(cachedTask);
        useWorkspaceStore.setState((state) => ({
          tasks: state.tasks.some((item) => item.id === cachedTask.id)
            ? state.tasks
            : [...state.tasks, cachedTask],
        }));
      })
      .catch((error: unknown) => {
        useWorkspaceStore.setState({
          error: `Could not restore offline task data: ${
            error instanceof Error ? error.message : 'storage error'
          }`,
        });
      });
    return () => {
      active = false;
    };
  }, [online, task, taskId, user?.id]);

  if (!task) {
    // Workspace may still be loading on a cold deep-link: show a skeleton
    // instead of flashing a false "Task not found." error.
    if (loading && tasks.length === 0) {
      return (
        <SafeAreaView style={styles.root} edges={['top']}>
          <ScreenHeader title="Task Details" onBack={() => navigation.goBack()} />
          <TaskDetailsSkeleton />
        </SafeAreaView>
      );
    }
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <ScreenHeader title="Task Details" onBack={() => navigation.goBack()} />
        <View style={styles.missingBox}>
          <Text style={styles.missingText}>Task not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const pMeta = getPriorityMeta(task.priority);
  const projectName =
    task.projectName ||
    projects.find((p) => p.id === task.projectId)?.name ||
    'TaskBoard Pro';
  const primaryAssignee = task.assignees?.[0];

  const openMenu = async () => {
    setDraftTitle(task.title);
    setDraftDescription(task.description ?? '');
    setDraftPriority(task.priority);
    setDraftColumnId(task.boardColumnId);
    setDraftDueDate(task.dueDate ? task.dueDate.slice(0, 10) : '');
    setMenuError(null);
    setMenuOpen(true);
    setMenuLoading(true);
    const fetched = await getTaskBoardColumns(task);
    setColumns(fetched);
    setMenuLoading(false);
  };

  const handleSave = async () => {
    if (!draftTitle.trim()) {
      setMenuError('Title is required.');
      return;
    }
    setSaving(true);
    setMenuError(null);
    const ok = await updateTask(task, {
      title: draftTitle.trim(),
      description: draftDescription.trim() ? draftDescription.trim() : null,
      priority: draftPriority,
      boardColumnId: draftColumnId,
      dueDate: draftDueDate.trim() ? draftDueDate.trim() : null,
    });
    setSaving(false);
    if (ok) {
      setMenuOpen(false);
    } else {
      setMenuError('Could not save changes. Check the due date (YYYY-MM-DD).');
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete task', `Delete "${task.title}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const ok = await deleteTask(task);
          if (ok) {
            setMenuOpen(false);
            navigation.goBack();
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader
        title="Task Details"
        onBack={() => navigation.goBack()}
        rightElement={
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Edit task ${task.title}`}
            onPress={() => void openMenu()}
            style={styles.moreBtn}
          >
            <MoreVertical size={20} color={colors.text} />
          </TouchableOpacity>
        }
      />

      <OfflineStatusBanner online={online} pendingTaskEdits={pendingTaskEdits} />

      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        <Text style={styles.taskTitle}>{task.title}</Text>

        <View style={[styles.priorityPill, { backgroundColor: pMeta.bg }]}>
          <Text style={[styles.priorityPillText, { color: pMeta.text }]}>
            {pMeta.label} Priority
          </Text>
        </View>

        <Text style={styles.description}>
          {task.description?.trim() ||
            'Add implementation details, acceptance criteria, and collaboration updates for your team.'}
        </Text>

        <View style={styles.metaTable}>
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Flag size={17} color={colors.textSecondary} />
              <Text style={styles.metaLabel}>Status</Text>
            </View>
            <Text style={styles.metaValue}>{task.columnName ?? '—'}</Text>
          </View>

          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Calendar size={17} color={colors.textSecondary} />
              <Text style={styles.metaLabel}>Due Date</Text>
            </View>
            <Text style={styles.metaValue}>{formatDueShort(task.dueDate)}</Text>
          </View>

          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Folder size={17} color={colors.textSecondary} />
              <Text style={styles.metaLabel}>Project</Text>
            </View>
            <Text style={styles.metaValue}>{projectName}</Text>
          </View>

          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <UserIcon size={17} color={colors.textSecondary} />
              <Text style={styles.metaLabel}>Assignee</Text>
            </View>
            <View style={styles.assigneeValueRow}>
              <AvatarCircle
                name={primaryAssignee?.name || user?.name || 'You'}
                seed={primaryAssignee?.id || user?.id}
                size={24}
              />
              <Text style={styles.metaValue}>
                {primaryAssignee
                  ? primaryAssignee.id === user?.id
                    ? 'You'
                    : primaryAssignee.name
                  : 'You'}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={menuOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={[styles.modalCard, styles.menuCard]} onPress={() => {}}>
            <View style={styles.menuHeader}>
              <Text style={styles.modalTitle}>Task Options</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close task options"
                onPress={() => setMenuOpen(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.cancelText}>Close</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>Title</Text>
              <InputField
                value={draftTitle}
                onChangeText={setDraftTitle}
                editable={!saving}
                placeholder="Task title"
              />

              <Text style={styles.fieldLabel}>Status</Text>
              <View style={styles.chipWrap}>
                {columns.map((col) => {
                  const selected = col.id === draftColumnId;
                  return (
                    <TouchableOpacity
                      key={col.id}
                      accessibilityRole="radio"
                      accessibilityLabel={`Status: ${col.name}`}
                      accessibilityState={{ selected }}
                      disabled={saving || menuLoading}
                      onPress={() => setDraftColumnId(col.id)}
                      style={[
                        styles.optionChip,
                        selected && {
                          borderColor: col.color,
                          backgroundColor: colors.surfaceMuted,
                        },
                      ]}
                    >
                      <View style={[styles.chipDot, { backgroundColor: col.color }]} />
                      <Text
                        style={[
                          styles.optionChipText,
                          selected && styles.optionChipTextActive,
                        ]}
                      >
                        {col.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                {menuLoading ? (
                  <ActivityIndicator
                    size="small"
                    color={colors.primary}
                    style={{ marginLeft: 6 }}
                  />
                ) : null}
                {!menuLoading && columns.length === 0 ? (
                  <Text style={styles.fieldHint}>No columns available</Text>
                ) : null}
              </View>

              <Text style={styles.fieldLabel}>Priority</Text>
              <View style={styles.chipWrap}>
                {PRIORITIES.map((p) => {
                  const meta = getPriorityMeta(p);
                  const selected = p === draftPriority;
                  return (
                    <TouchableOpacity
                      key={p}
                      accessibilityRole="radio"
                      accessibilityLabel={`Priority: ${meta.label}`}
                      accessibilityState={{ selected }}
                      disabled={saving}
                      onPress={() => setDraftPriority(p)}
                      style={[
                        styles.optionChip,
                        selected && {
                          borderColor: meta.dotColor,
                          backgroundColor: meta.bg,
                        },
                      ]}
                    >
                      <View style={[styles.chipDot, { backgroundColor: meta.dotColor }]} />
                      <Text
                        style={[
                          styles.optionChipText,
                          selected && { color: meta.text },
                        ]}
                      >
                        {meta.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Due Date</Text>
              <InputField
                value={draftDueDate}
                onChangeText={setDraftDueDate}
                editable={!saving}
                placeholder="YYYY-MM-DD"
                leftIcon={<Calendar size={17} color={colors.textMuted} />}
              />

              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                value={draftDescription}
                onChangeText={setDraftDescription}
                editable={!saving}
                placeholder="Add details..."
                placeholderTextColor={colors.textMuted}
                multiline
                style={styles.descriptionInput}
              />

              {menuError ? <Text style={styles.errorText}>{menuError}</Text> : null}

              <PrimaryButton
                label="Save Changes"
                loading={saving}
                onPress={() => void handleSave()}
                style={{ marginTop: 16 }}
              />
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Delete task ${task.title}`}
                onPress={handleDelete}
                disabled={saving}
                style={styles.deleteBtn}
              >
                <Text style={styles.deleteText}>Delete Task</Text>
              </TouchableOpacity>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  moreBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 24,
  },
  taskTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: c.text,
  },
  priorityPill: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  priorityPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  description: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 21,
    color: c.textSecondary,
  },
  metaTable: {
    marginTop: 20,
    gap: 14,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaLabelCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  metaLabel: {
    fontSize: 14,
    color: c.textSecondary,
    fontWeight: '500',
  },
  metaValue: {
    fontSize: 14,
    fontWeight: '700',
    color: c.text,
  },
  assigneeValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  missingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingText: {
    color: c.textSecondary,
    fontSize: 15,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: c.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: 20,
    paddingBottom: 28,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: c.text,
  },
  menuCard: {
    maxHeight: '88%',
    paddingBottom: 18,
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  fieldLabel: {
    marginTop: 14,
    marginBottom: 7,
    fontSize: 13,
    fontWeight: '700',
    color: c.textSecondary,
  },
  fieldHint: {
    fontSize: 13,
    color: c.textMuted,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  optionChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.textSecondary,
  },
  optionChipTextActive: {
    color: c.text,
  },
  errorText: {
    marginTop: 12,
    fontSize: 13,
    color: c.danger,
  },
  deleteBtn: {
    alignItems: 'center',
    marginTop: 14,
    paddingVertical: 8,
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '700',
    color: c.danger,
  },
  descriptionInput: {
    marginTop: 12,
    height: 92,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: c.border,
    padding: 12,
    fontSize: 14,
    color: c.text,
    textAlignVertical: 'top',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: c.textSecondary,
  },
});
}
