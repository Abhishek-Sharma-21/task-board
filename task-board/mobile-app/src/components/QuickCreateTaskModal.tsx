import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Calendar, FileText, Type, X } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { useWorkspaceStore } from '../store/workspace.store';
import type { TaskPriority } from '../types/models';
import { InputField, PrimaryButton, AvatarCircle } from './Common';
import { workspaceApi, projectsApi } from '../api/endpoints';

const PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

/** Live keyboard height so the bottom sheet can sit fully above it.
 *  (KeyboardAvoidingView inside a transparent Modal is unreliable on
 *  Android, so the sheet is lifted with explicit padding instead.) */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) =>
      setHeight(e.endCoordinates.height),
    );
    const hideSub = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  return height;
}

export function QuickCreateTaskModal({
  visible,
  defaultProjectId,
  onClose,
}: {
  visible: boolean;
  defaultProjectId?: string;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible ? (
        <QuickCreateTaskSheet defaultProjectId={defaultProjectId} onClose={onClose} />
      ) : null}
    </Modal>
  );
}

function QuickCreateTaskSheet({
  defaultProjectId,
  onClose,
}: {
  defaultProjectId?: string;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { projects, createTaskInProject, activeWorkspaceId, personalWorkspace } =
    useWorkspaceStore();
  const keyboardHeight = useKeyboardHeight();
  const [projectId, setProjectId] = useState(defaultProjectId ?? projects[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assigneeId, setAssigneeId] = useState<string | undefined>();
  const [assignees, setAssignees] = useState<{ id: string; name: string; email: string }[]>([]);
  const [loadingAssignees, setLoadingAssignees] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Projects may load after the sheet mounts (initial state captured them
  // before loadAll finished); derive the effective selection instead of
  // syncing state in an effect.
  const effectiveProjectId = projectId || projects[0]?.id || '';

  // Fetch assignee candidates based on active workspace type
  const fetchAssignees = useCallback(async () => {
    setLoadingAssignees(true);
    try {
      const isPersonal = personalWorkspace && activeWorkspaceId === personalWorkspace.id;
      let list: { id: string; name: string; email: string }[] = [];
      if (isPersonal || !activeWorkspaceId) {
        const res = await projectsApi.listPersonalCollaborators();
        list = (res.data ?? []).map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
        }));
      } else {
        const res = await workspaceApi.listOrgMembers(activeWorkspaceId);
        list = (res.data ?? []).map((m) => ({
          id: m.userId,
          name: m.name,
          email: m.email,
        }));
      }
      setAssignees(list);
    } catch {
      setAssignees([]);
    } finally {
      setLoadingAssignees(false);
    }
  }, [activeWorkspaceId, personalWorkspace]);

  useFocusEffect(
    useCallback(() => {
      void fetchAssignees();
    }, [fetchAssignees]),
  );

  async function handleSubmit() {
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    // No projectId is fine: the store falls back to the active workspace's
    // first project, auto-creating a "Personal" project when there is none.
    const created = await createTaskInProject({
      projectId: effectiveProjectId || undefined,
      title,
      description,
      priority,
      startDate: startDate || undefined,
      dueDate: dueDate || undefined,
      assigneeId,
    });
    setSubmitting(false);
    if (created) {
      onClose();
    } else {
      setError(useWorkspaceStore.getState().error ?? 'Could not create task');
    }
  }

  return (
    <Pressable
      style={[styles.backdrop, keyboardHeight > 0 ? { paddingBottom: keyboardHeight } : null]}
      onPress={onClose}
    >
      <Pressable style={styles.sheet} onPress={() => {}}>
        <View style={styles.header}>
            <Text style={styles.title}>New Task</Text>
            <TouchableOpacity onPress={onClose}>
              <X size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            {!defaultProjectId && projects.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.label}>Project</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {projects.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      disabled={submitting}
                      onPress={() => setProjectId(p.id)}
                      style={[
                        styles.chip,
                        effectiveProjectId === p.id && styles.chipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          effectiveProjectId === p.id && styles.chipTextActive,
                        ]}
                      >
                        {p.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {!defaultProjectId && projects.length === 0 ? (
              <Text style={styles.label}>
                No project yet — a “Personal” project will be created automatically.
              </Text>
            ) : null}

            <InputField
              leftIcon={<Type size={17} color={colors.textMuted} />}
              placeholder="Task title"
              value={title}
              onChangeText={setTitle}
              autoCapitalize="sentences"
              editable={!submitting}
            />

            <InputField
              leftIcon={<FileText size={17} color={colors.textMuted} />}
              placeholder="Description (optional)"
              value={description}
              onChangeText={setDescription}
              autoCapitalize="sentences"
              editable={!submitting}
            />

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Priority</Text>
              <View style={styles.priorityRow}>
                {PRIORITIES.map((p) => (
                  <TouchableOpacity
                    key={p}
                    disabled={submitting}
                    onPress={() => setPriority(p)}
                    style={[styles.chip, priority === p && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, priority === p && styles.chipTextActive]}
                    >
                      {p}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <InputField
              leftIcon={<Calendar size={17} color={colors.textMuted} />}
              placeholder="Start date (YYYY-MM-DD, optional)"
              value={startDate}
              onChangeText={setStartDate}
              editable={!submitting}
            />

            <InputField
              leftIcon={<Calendar size={17} color={colors.textMuted} />}
              placeholder="Due date (YYYY-MM-DD, optional)"
              value={dueDate}
              onChangeText={setDueDate}
              editable={!submitting}
            />

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Assignee</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {loadingAssignees ? (
                  <View style={{ width: 80, height: 60 }} />
                ) : (
                  assignees.map((member) => (
                    <TouchableOpacity
                      key={member.id}
                      disabled={submitting}
                      onPress={() =>
                        setAssigneeId(assigneeId === member.id ? undefined : member.id)
                      }
                      style={[
                        styles.assigneeChip,
                        assigneeId === member.id && styles.assigneeChipActive,
                      ]}
                    >
                      <View style={{ width: 30, height: 30, borderRadius: 15, overflow: 'hidden' }}>
                        <AvatarCircle
                          name={member.name}
                          seed={member.id}
                          size={30}
                        />
                      </View>
                      <Text style={[styles.chipText, assigneeId === member.id && styles.chipTextActive]}>{member.name}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
              {assignees.length === 0 && !loadingAssignees ? (
                <Text style={styles.emptyText}>No members available</Text>
              ) : null}
              {assigneeId ? (
                <TouchableOpacity
                  onPress={() => setAssigneeId(undefined)}
                  style={styles.removeAssignee}
                >
                  <Text style={styles.removeAssigneeText}>Remove</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <PrimaryButton
              label="Create Task"
              loading={submitting}
              onPress={() => void handleSubmit()}
              style={{ marginTop: 6 }}
            />
        </ScrollView>
      </Pressable>
    </Pressable>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: c.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    color: c.text,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: c.textSecondary,
  },
  priorityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  chipActive: {
    borderColor: c.primary,
    backgroundColor: c.primarySoft,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.textSecondary,
  },
  chipTextActive: {
    color: c.primary,
  },
  errorText: {
    color: c.danger,
    fontSize: 13,
    fontWeight: '500',
  },
  assigneeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  assigneeChipActive: {
    borderColor: c.primary,
    backgroundColor: c.primarySoft,
  },
  emptyText: {
    fontSize: 12,
    color: c.textMuted,
  },
  removeAssignee: {
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceMuted,
  },
  removeAssigneeText: {
    fontSize: 11,
    color: c.textSecondary,
    fontWeight: '500',
  },
});
}
