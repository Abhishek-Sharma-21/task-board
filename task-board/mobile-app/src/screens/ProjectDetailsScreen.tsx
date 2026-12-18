import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, ChevronRight, Folder, MoreVertical, Pencil, Plus, UserPlus } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { projectsApi, tasksApi } from '../api/endpoints';
import {
  AvatarCircle,
  formatDueShort,
  getPriorityMeta,
  InputField,
  PrimaryButton,
  ScreenHeader,
} from '../components/Common';
import { ProjectChatSection } from '../components/ProjectChatSection';
import { runSwr, useSummaryCacheStore } from '../lib/swr-cache';
import {
  MembersListSkeleton,
  ProjectDetailsSkeleton,
  TasksListSkeleton,
} from '../components/Skeleton';
import { QuickCreateTaskModal } from '../components/QuickCreateTaskModal';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';
import type { ProjectItem, ProjectMemberItem, TaskItem, BoardColumn } from '../types/models';

type Props = NativeStackScreenProps<AppStackParamList, 'ProjectDetails'>;
type DetailTab = 'Tasks' | 'Members' | 'Chat';

interface ProjectDetailsCache {
  project: ProjectItem | null;
  tasks: TaskItem[];
  members: ProjectMemberItem[];
}

export function ProjectDetailsScreen({ navigation, route }: Props) {
  const { projectId } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { projects, tasks: storeTasks, toggleTaskDone, loadAll } = useWorkspaceStore();

  const [detailTab, setDetailTab] = useState<DetailTab>('Tasks');
  // SWR seed: revisiting this project renders the previous fetch instantly
  // (before the focus revalidation below completes).
  const detailsCacheKey = `project-details:${projectId}`;
  const [project, setProject] = useState<ProjectItem | null>(() => {
    const cached = useSummaryCacheStore.getState().getEntry<ProjectDetailsCache>(detailsCacheKey);
    return cached?.data.project ?? projects.find((p) => p.id === projectId) ?? null;
  });
  const [members, setMembers] = useState<ProjectMemberItem[]>(() => {
    const cached = useSummaryCacheStore.getState().getEntry<ProjectDetailsCache>(detailsCacheKey);
    return cached?.data.members ?? [];
  });
  const [projectTasks, setProjectTasks] = useState<TaskItem[]>(() => {
    const cached = useSummaryCacheStore.getState().getEntry<ProjectDetailsCache>(detailsCacheKey);
    return cached?.data.tasks ?? storeTasks.filter((t) => t.projectId === projectId);
  });
  const [loading, setLoading] = useState(false);
  const [addTaskOpen, setAddTaskOpen] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Task delete confirmation
  const [taskDeleteOpen, setTaskDeleteOpen] = useState<{ taskId: string; projectId: string; boardId: string } | null>(null);
  const [taskMenuOpen, setTaskMenuOpen] = useState<{ taskId: string; projectId: string; boardId: string } | null>(null);

  // Task status change sheet (long press)
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [statusSheetTask, setStatusSheetTask] = useState<TaskItem | null>(null);
  const [statusSheetColumns, setStatusSheetColumns] = useState<BoardColumn[]>([]);
  const [statusSheetLoading, setStatusSheetLoading] = useState(false);

  // SWR: cached details render instantly on focus; the fetch below still
  // runs in the background (deduped) and updates the screen + cache.
  const fetchDetails = useCallback(() => {
    runSwr<ProjectDetailsCache>(
      detailsCacheKey,
      async () => {
        const [wsRes, membersRes] = await Promise.all([
          projectsApi.getWorkspace(projectId).catch(() => null),
          projectsApi.listMembers(projectId).catch(() => ({ data: [] as ProjectMemberItem[] })),
        ]);
        return {
          project: wsRes?.project ?? null,
          tasks:
            wsRes?.tasks ??
            useWorkspaceStore.getState().tasks.filter((t) => t.projectId === projectId),
          members: membersRes.data?.length ? membersRes.data : (wsRes?.members ?? []),
        };
      },
      {
        onData: (data) => {
          if (data.project) {
            setProject(data.project);
          }
          setProjectTasks(data.tasks);
          setMembers(data.members);
        },
        onLoadingChange: (value) => setLoading(value),
        onError: () => undefined,
      },
    );
  }, [detailsCacheKey, projectId]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      void fetchDetails();
    });
    return unsubscribe;
  }, [navigation, fetchDetails]);

  const syncedTasks = useMemo(() => {
    if (projectTasks.length > 0) return projectTasks;
    return storeTasks.filter((t) => t.projectId === projectId);
  }, [projectTasks, storeTasks, projectId]);

  const pendingCount = useMemo(
    () => syncedTasks.filter((t) => !t.completedAt && t.columnType !== 'DONE').length,
    [syncedTasks],
  );

  const openEditModal = () => {
    setEditName(project?.name || '');
    setEditDesc(project?.description || '');
    setEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editName.trim() || !project) return;
    setSavingEdit(true);
    try {
      const updated = await projectsApi.update(project.id, {
        name: editName.trim(),
        description: editDesc.trim() || null,
      });
      setProject(updated);
      setEditOpen(false);
      await loadAll(true);
    } finally {
      setSavingEdit(false);
    }
  };

  // Open status change sheet on long press
  const openStatusSheet = async (task: TaskItem) => {
    setStatusSheetTask(task);
    setStatusSheetLoading(true);
    setStatusSheetOpen(true);
    try {
      const ws = await projectsApi.getWorkspace(task.projectId);
      const board = ws.boards.find((b) => b.id === task.boardId) ?? ws.boards[0];
      setStatusSheetColumns(board?.columns ?? []);
    } catch {
      setStatusSheetColumns([]);
    } finally {
      setStatusSheetLoading(false);
    }
  };

  const closeStatusSheet = () => {
    setStatusSheetOpen(false);
    setStatusSheetTask(null);
    setStatusSheetColumns([]);
  };

  const handleChangeStatus = async (columnId: string) => {
    const task = statusSheetTask;
    if (!task) return;
    const { updateTask } = useWorkspaceStore.getState();
    await updateTask(task, { boardColumnId: columnId });
    closeStatusSheet();
    await fetchDetails();
  };

  const openTaskMenu = (task: TaskItem, e: any) => {
    e.stopPropagation();
    setTaskMenuOpen({ taskId: task.id, projectId: task.projectId, boardId: task.boardId });
  };

  const closeTaskMenu = () => {
    setTaskMenuOpen(null);
  };

  // Cold deep-link (project not seeded from the store yet): full-page skeleton
  // instead of placeholder hero/metrics text.
  if (loading && !project && syncedTasks.length === 0) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <ScreenHeader title="Project Details" onBack={() => navigation.goBack()} />
        <ProjectDetailsSkeleton
          tab={detailTab === 'Members' ? 'members' : detailTab === 'Chat' ? 'chat' : 'tasks'}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader
        title="Project Details"
        onBack={() => navigation.goBack()}
        rightElement={
          <TouchableOpacity onPress={openEditModal} style={styles.editIconBtn}>
            <Pencil size={19} color={colors.text} />
          </TouchableOpacity>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollBody}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heroCenter}>
          <View style={styles.heroFolder}>
            <Folder size={28} color={colors.primary} fill={colors.primary} />
          </View>
          <Text style={styles.projectName}>{project?.name || 'Project'}</Text>
          <Text style={styles.projectDesc}>
            {project?.description || 'Main product development project for TaskBoard application.'}
          </Text>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metricCol}>
            <Text style={styles.metricVal}>{syncedTasks.length}</Text>
            <Text style={styles.metricLbl}>Tasks</Text>
          </View>
          <View style={styles.metricCol}>
            <Text style={styles.metricVal}>{members.length}</Text>
            <Text style={styles.metricLbl}>Members</Text>
          </View>
          <View style={styles.metricCol}>
            <Text style={styles.metricVal}>{pendingCount}</Text>
            <Text style={styles.metricLbl}>Pending</Text>
          </View>
        </View>

        <View style={styles.tabsRow}>
          {(['Tasks', 'Members', 'Chat'] as DetailTab[]).map((tab) => {
            const active = detailTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setDetailTab(tab)}
                style={[styles.tabItem, active && styles.tabItemActive]}
              >
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading && syncedTasks.length === 0 ? (
          <View style={{ marginTop: 16 }}>
            <TasksListSkeleton count={4} />
          </View>
        ) : detailTab === 'Tasks' ? (
          <View style={styles.sectionList}>
            {syncedTasks.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No tasks in this project yet.</Text>
              </View>
            ) : (
              syncedTasks.map((task) => {
                const meta = getPriorityMeta(task.priority);
                const done = Boolean(task.completedAt) || task.columnType === 'DONE';
                const isMenuOpen = taskMenuOpen?.taskId === task.id;
                return (
                  <TouchableOpacity
                    key={task.id}
                    activeOpacity={0.82}
                    style={styles.taskCard}
                    onPress={() => navigation.navigate('TaskDetails', { taskId: task.id })}
                    onLongPress={() => openStatusSheet(task)}
                  >
                    <TouchableOpacity
                      onPress={async () => {
                        await toggleTaskDone(task);
                        fetchDetails();
                      }}
                      style={[styles.radioCircle, done && styles.radioCircleDone]}
                    >
                      {done ? <Check size={12} color="#FFFFFF" /> : null}
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.taskTitle} numberOfLines={1}>
                        {task.title}
                      </Text>
                      <View style={styles.taskSubRow}>
                        <View style={[styles.dot, { backgroundColor: meta.dotColor }]} />
                        <Text style={[styles.priorityTxt, { color: meta.text }]}>{meta.label}</Text>
                        <Text style={styles.bullet}>•</Text>
                        <Text style={styles.dueTxt}>{formatDueShort(task.dueDate)}</Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={(e) => openTaskMenu(task, e)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <MoreVertical size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                    {isMenuOpen ? (
                      <View style={styles.taskMenuCard}>
                        <TouchableOpacity
                          style={styles.taskMenuItem}
                          onPress={() => {
                            setTaskMenuOpen(null);
                            navigation.navigate('TaskDetails', { taskId: task.id });
                          }}
                        >
                          <Text style={styles.taskMenuItemText}>Open Task</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.taskMenuItem, styles.taskMenuItemDanger]}
                          onPress={() => {
                            setTaskDeleteOpen({
                              taskId: task.id,
                              projectId: task.projectId,
                              boardId: task.boardId,
                            });
                            setTaskMenuOpen(null);
                          }}
                        >
                          <Text style={styles.taskMenuItemText}>Delete Task</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        ) : detailTab === 'Members' ? (
          <View style={styles.sectionList}>
            {loading && members.length === 0 ? (
              <MembersListSkeleton count={4} trailing="pill" />
            ) : (
              <>
                {members.map((m) => (
                  <View key={m.id} style={styles.memberCard}>
                    <AvatarCircle name={m.user?.name || 'Member'} seed={m.userId} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.memberName}>{m.user?.name}</Text>
                      <Text style={styles.memberEmail}>{m.user?.email}</Text>
                    </View>
                    <View style={styles.rolePill}>
                      <Text style={styles.rolePillText}>{m.role}</Text>
                    </View>
                  </View>
                ))}

                <TouchableOpacity
                  style={styles.addMemberRowBtn}
                  onPress={() =>
                    navigation.navigate('AddMember', {
                      projectId,
                      existingMemberIds: members.map((m) => m.userId),
                    })
                  }
                >
                  <UserPlus size={18} color={colors.primary} />
                  <Text style={styles.addMemberRowText}>Add Members</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        ) : (
          <ProjectChatSection key={projectId} projectId={projectId} />
        )}
      </ScrollView>

      {detailTab !== 'Chat' ? (
        <View style={styles.footerBar}>
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.addTaskBtn}
            onPress={() => setAddTaskOpen(true)}
          >
            <Plus size={18} color="#FFFFFF" />
            <Text style={styles.addTaskBtnText}>Add Task</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <QuickCreateTaskModal
        visible={addTaskOpen}
        defaultProjectId={projectId}
        onClose={() => {
          setAddTaskOpen(false);
          fetchDetails();
        }}
      />

      <Modal
        visible={editOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setEditOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Edit Project</Text>
            <InputField
              placeholder="Project Name"
              value={editName}
              onChangeText={setEditName}
              containerStyle={{ marginTop: 14 }}
              editable={!savingEdit}
            />
            <InputField
              placeholder="Description"
              value={editDesc}
              onChangeText={setEditDesc}
              containerStyle={{ marginTop: 10 }}
              editable={!savingEdit}
            />
            <PrimaryButton
              label="Save Changes"
              loading={savingEdit}
              onPress={handleSaveEdit}
              style={{ marginTop: 16 }}
            />
            <TouchableOpacity
              disabled={savingEdit}
              onPress={() => setEditOpen(false)}
              style={styles.cancelLink}
            >
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Task Status Change Sheet */}
      <Modal
        visible={statusSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={closeStatusSheet}
      >
        <Pressable style={styles.statusSheetBackdrop} onPress={closeStatusSheet}>
          <Pressable style={styles.statusSheetCard} onPress={() => {}}>
            <View style={styles.statusSheetHeader}>
              <Text style={styles.statusSheetTitle}>Change Status</Text>
              <TouchableOpacity
                onPress={closeStatusSheet}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <ChevronRight size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {statusSheetTask ? (
              <Text style={styles.statusSheetTaskTitle} numberOfLines={1}>
                {statusSheetTask.title}
              </Text>
            ) : null}
            {statusSheetLoading ? (
              <View style={styles.statusSheetLoading}>
                <Text style={styles.statusSheetLoadingText}>Loading columns...</Text>
              </View>
            ) : statusSheetColumns.length > 0 ? (
              <ScrollView
                contentContainerStyle={styles.statusSheetList}
                showsVerticalScrollIndicator={false}
              >
                {statusSheetColumns.map((col) => (
                  <TouchableOpacity
                    key={col.id}
                    onPress={() => handleChangeStatus(col.id)}
                    style={[
                      styles.statusSheetOption,
                      statusSheetTask?.boardColumnId === col.id && styles.statusSheetOptionActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusSheetOptionText,
                        statusSheetTask?.boardColumnId === col.id &&
                          styles.statusSheetOptionTextActive,
                      ]}
                    >
                      {col.name}
                    </Text>
                    {statusSheetTask?.boardColumnId === col.id ? (
                      <Check size={18} color={colors.primary} strokeWidth={3} />
                    ) : null}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <View style={styles.statusSheetEmpty}>
                <Text style={styles.statusSheetEmptyText}>No columns available</Text>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Task Delete Confirmation */}
      {taskDeleteOpen ? (
        <Modal visible transparent animationType="fade">
          <Pressable style={styles.modalBackdrop} onPress={() => setTaskDeleteOpen(null)}>
            <Pressable style={styles.modalCard} onPress={() => {}}>
              <Text style={styles.modalTitle}>Delete Task</Text>
              <Text style={styles.cancelLinkText}>
                Are you sure you want to delete this task? This cannot be undone.
              </Text>
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelLink}
                  onPress={() => setTaskDeleteOpen(null)}
                >
                  <Text style={styles.cancelLinkText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    { backgroundColor: '#EF4444' },
                  ]}
                  onPress={async () => {
                    const td = taskDeleteOpen;
                    if (!td) return;
                    setTaskDeleteOpen(null);
                    try {
                      await tasksApi.remove(td.projectId, td.boardId, td.taskId);
                      await fetchDetails();
                      await loadAll(true);
                    } catch {
                      // error handled by store
                    }
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>Delete</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: c.background,
    },
    editIconBtn: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollBody: {
      paddingHorizontal: 18,
      paddingBottom: 92,
    },
    heroCenter: {
      alignItems: 'center',
      marginTop: 8,
    },
    heroFolder: {
      width: 58,
      height: 58,
      borderRadius: 16,
      backgroundColor: c.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    projectName: {
      marginTop: 12,
      fontSize: 20,
      fontWeight: '800',
      color: c.text,
      textAlign: 'center',
    },
    projectDesc: {
      marginTop: 6,
      fontSize: 13,
      lineHeight: 19,
      color: c.textSecondary,
      textAlign: 'center',
      paddingHorizontal: 14,
    },
    metricsRow: {
      flexDirection: 'row',
      marginTop: 18,
      paddingVertical: 10,
    },
    metricCol: {
      flex: 1,
      alignItems: 'center',
    },
    metricVal: {
      fontSize: 20,
      fontWeight: '800',
      color: c.text,
    },
    metricLbl: {
      marginTop: 2,
      fontSize: 12,
      color: c.textSecondary,
      fontWeight: '500',
    },
    tabsRow: {
      flexDirection: 'row',
      borderBottomWidth: 1,
      borderBottomColor: c.border,
      marginTop: 8,
    },
    tabItem: {
      flex: 1,
      paddingVertical: 11,
      alignItems: 'center',
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    tabItemActive: {
      borderBottomColor: c.primary,
    },
    tabLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: c.textSecondary,
    },
    tabLabelActive: {
      color: c.primary,
      fontWeight: '700',
    },
    sectionList: {
      marginTop: 14,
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
    taskSubRow: {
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
      color: c.textMuted,
      fontSize: 12,
    },
    dueTxt: {
      fontSize: 12,
      color: c.textSecondary,
    },
    memberCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      padding: 12,
      gap: 12,
      ...CARD_SHADOW,
    },
    memberName: {
      fontSize: 14,
      fontWeight: '700',
      color: c.text,
    },
    memberEmail: {
      fontSize: 12,
      color: c.textSecondary,
    },
    rolePill: {
      backgroundColor: c.primarySoft,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
    },
    rolePillText: {
      fontSize: 11,
      fontWeight: '700',
      color: c.primary,
    },
    addMemberRowBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: c.primarySoft,
      borderRadius: RADIUS.md,
      paddingVertical: 13,
      marginTop: 4,
    },
    addMemberRowText: {
      fontSize: 14,
      fontWeight: '700',
      color: c.primary,
    },
    emptyCard: {
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      padding: 20,
      alignItems: 'center',
    },
    emptyText: {
      fontSize: 13,
      color: c.textSecondary,
    },
    footerBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 18,
      backgroundColor: c.background,
    },
    addTaskBtn: {
      height: 48,
      borderRadius: RADIUS.md,
      backgroundColor: c.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      ...CARD_SHADOW,
    },
    addTaskBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '700',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: 'center',
      padding: 24,
    },
    modalCard: {
      backgroundColor: c.surface,
      borderRadius: RADIUS.xl,
      padding: 20,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: c.text,
    },
    cancelLink: {
      alignItems: 'center',
      marginTop: 14,
    },
    cancelLinkText: {
      color: c.textSecondary,
      fontSize: 14,
      fontWeight: '600',
    },
    statusSheetBackdrop: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: 'flex-end',
    },
    statusSheetCard: {
      backgroundColor: c.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      paddingBottom: 32,
      maxHeight: '85%',
    },
    statusSheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    statusSheetTitle: {
      fontSize: 19,
      fontWeight: '700',
      color: c.text,
    },
    statusSheetTaskTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: c.textSecondary,
      marginBottom: 12,
      paddingHorizontal: 4,
    },
    statusSheetLoading: {
      paddingVertical: 20,
      alignItems: 'center',
    },
    statusSheetLoadingText: {
      color: c.textMuted,
      fontSize: 14,
    },
    statusSheetList: {
      gap: 8,
      paddingHorizontal: 4,
    },
    statusSheetOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 14,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    statusSheetOptionActive: {
      borderColor: c.primary,
      backgroundColor: c.primarySoft,
    },
    statusSheetOptionText: {
      fontSize: 15,
      fontWeight: '600',
      color: c.text,
    },
    statusSheetOptionTextActive: {
      color: c.primary,
    },
    statusSheetEmpty: {
      paddingVertical: 20,
      alignItems: 'center',
    },
    statusSheetEmptyText: {
      color: c.textMuted,
      fontSize: 14,
    },
    taskMenuCard: {
      backgroundColor: c.surface,
      borderRadius: RADIUS.md,
      paddingVertical: 6,
      ...CARD_SHADOW,
    },
    taskMenuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    taskMenuItemDanger: {
      backgroundColor: '#FEE2E2',
    },
    taskMenuItemText: {
      fontSize: 14,
      fontWeight: '600',
      color: c.text,
    },
    modalActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 8,
      marginTop: 14,
    },
  });
}
