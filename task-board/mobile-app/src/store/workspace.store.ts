import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import {
  createClient,
  type PubSubClient,
  type TokenRequest,
} from '@ably/pubsub-device';
import { create } from 'zustand';
import { ApiError } from '../api/client';
import { notificationsApi, projectsApi, tasksApi, workspaceApi } from '../api/endpoints';
import {
  readDueDateRemindersEnabled,
  readOfflineProject,
  readOfflineWorkspace,
  readQueuedTaskEdits,
  writeDueDateRemindersEnabled,
  writeOfflineWorkspace,
  writeQueuedTaskEdits,
} from '../lib/offline-storage';
import { mergeQueuedTaskEdit, type QueuedTaskEdit } from '../lib/offline-queue';
import { useSummaryCacheStore, WORKSPACE_REVALIDATE_STALE_MS } from '../lib/swr-cache';
import { useAuthStore } from './auth.store';
import type {
  BoardColumn,
  DashboardOverviewResponse,
  MySpaceResponse,
  NotificationCategory,
  NotificationItem,
  NotificationPausePreset,
  PersonalNotificationPreferences,
  ProjectItem,
  ProjectStatus,
  TaskComment,
  TaskItem,
  TaskPriority,
  UpdatePersonalPreferencesInput,
  WorkspaceSummary,
} from '../types/models';

const ACTIVE_WORKSPACE_KEY = 'taskboard_mobile_active_workspace';
const APPEARANCE_THEME_KEY = 'taskboard_mobile_appearance_theme';

async function storageGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function storageSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function storageRemove(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export interface ActiveWorkspaceOption {
  id: string;
  name: string;
  subtitle: string;
  workspaceType: 'PERSONAL' | 'ORGANIZATION';
}

interface WorkspaceState {
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  /** Timestamp of the last successful loadAll; drives focus revalidation. */
  lastLoadedAt: number | null;

  personalWorkspace: WorkspaceSummary | null;
  organizations: Array<{
    id: string;
    role: 'Owner' | 'Admin' | 'Member';
    organization: WorkspaceSummary;
  }>;
  activeWorkspaceId: string | null;

  mySpace: MySpaceResponse | null;
  dashboard: DashboardOverviewResponse | null;
  projects: Array<ProjectItem & { taskCount?: number }>;
  tasks: TaskItem[];
  notifications: NotificationItem[];
  unreadCount: number;
  notificationsRealtimeConnected: boolean;
  notificationsRealtimeConfigured: boolean | null;
  preferences: PersonalNotificationPreferences | null;
  appearanceTheme: 'System' | 'Light' | 'Dark';
  language: string;
  localCommentsByTask: Record<string, TaskComment[]>;
  online: boolean;
  pendingTaskEdits: number;
  dueDateRemindersEnabled: boolean;
  offlineHydratedUserId: string | null;

  hydrateOfflineCache: (userId: string) => Promise<void>;
  setOnline: (online: boolean) => void;
  flushQueuedTaskEdits: () => Promise<void>;
  setDueDateRemindersEnabled: (enabled: boolean) => Promise<void>;
  loadAll: (isRefresh?: boolean, opts?: { silent?: boolean }) => Promise<void>;
  /** Background-revalidate the workspace summary when the cached copy is
   *  older than WORKSPACE_REVALIDATE_STALE_MS (tab focus / app foreground).
   *  Concurrent calls share the in-flight loadAll (deduped). */
  revalidateIfStale: () => Promise<void>;
  selectWorkspace: (workspaceId: string) => Promise<void>;
  createOrganization: (input: { name: string; description?: string }) => Promise<WorkspaceSummary | null>;
  updateOrganization: (input: {
    organizationId: string;
    name?: string;
    description?: string;
  }) => Promise<WorkspaceSummary | null>;
  deleteOrganization: (organizationId: string) => Promise<boolean>;
  createProject: (input: {
    name: string;
    status: ProjectStatus;
    description?: string;
    memberIds?: string[];
  }) => Promise<ProjectItem | null>;
  createTaskInProject: (input: {
    /** Omit to use the active workspace's first project, auto-creating a
     *  "Personal" project when the workspace has none yet. */
    projectId?: string;
    title: string;
    description?: string;
    priority: TaskPriority;
    startDate?: string;
    dueDate?: string;
    assigneeId?: string;
  }) => Promise<TaskItem | null>;
  toggleTaskDone: (task: TaskItem) => Promise<void>;
  getTaskBoardColumns: (task: TaskItem) => Promise<BoardColumn[]>;
  updateTask: (
    task: TaskItem,
    patch: {
      title?: string;
      description?: string | null;
      boardColumnId?: string;
      priority?: TaskPriority;
      dueDate?: string | null;
    },
  ) => Promise<boolean>;
  deleteTask: (task: TaskItem) => Promise<boolean>;
  addTaskComment: (taskId: string, authorName: string, text: string) => void;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  connectNotificationsRealtime: (userId: string) => Promise<void>;
  disconnectNotificationsRealtime: () => void;
  updatePreferences: (patch: UpdatePersonalPreferencesInput) => Promise<boolean>;
  pauseNotifications: (preset: NotificationPausePreset) => Promise<boolean>;
  refreshPreferences: () => Promise<PersonalNotificationPreferences | null>;
  setAppearanceTheme: (theme: 'System' | 'Light' | 'Dark') => void;
  hydrateAppearanceTheme: () => Promise<void>;
  setLanguage: (lang: string) => void;
  reset: () => void;
}

function getWorkspaceFilter(
  activeId: string | null,
  personal: WorkspaceSummary | null,
): { organizationId?: string; workspaceType?: 'PERSONAL' | 'ORGANIZATION' } | undefined {
  if (!activeId) return undefined;
  if (personal && activeId === personal.id) {
    return { organizationId: personal.id, workspaceType: 'PERSONAL' };
  }
  return { organizationId: activeId, workspaceType: 'ORGANIZATION' };
}

// --- Ably realtime notifications (subscribe-only capability tokens) ---
let realtimeClient: PubSubClient | null = null;
let subscribedUserId: string | null = null;

function teardownNotificationsRealtime() {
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

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function normalizeTimestamp(value: unknown): string {
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value).toISOString();
  if (value instanceof Date) return value.toISOString();
  return new Date().toISOString();
}

/**
 * Backend realtime payload (`{ notification, unreadCount, suppressToast }`)
 * uses the REST notification shape (`type`, `isRead`, ...); map it onto the
 * mobile NotificationItem shape used by the list UI.
 */
function toNotificationItem(raw: Record<string, unknown>, userId: string): NotificationItem | null {
  const id = asString(raw.id);
  if (!id) return null;
  const category = asString(raw.type) ?? asString(raw.category) ?? 'update';
  const createdAt = normalizeTimestamp(raw.createdAt);
  const readAt =
    asString(raw.readAt) ?? (raw.isRead === true ? createdAt : null);
  return {
    id,
    userId,
    category,
    title: asString(raw.title) ?? '',
    message: asString(raw.message) ?? '',
    readAt,
    createdAt,
    metadata: {
      type: category,
      actionUrl: raw.actionUrl ?? null,
      organizationId: raw.organizationId ?? null,
      projectId: raw.projectId ?? null,
      boardId: raw.boardId ?? null,
      taskId: raw.taskId ?? null,
      actor: raw.actor ?? null,
      suppressedByDnd: raw.suppressedByDnd ?? null,
    },
  };
}

/** Per-workspace summary payload cached for instant workspace switches. */
interface WorkspaceSummaryCache {
  dashboard: DashboardOverviewResponse | null;
  projects: Array<ProjectItem & { taskCount?: number }>;
  tasks: TaskItem[];
  preferences: PersonalNotificationPreferences | null;
}

function workspaceSummaryCacheKey(workspaceId: string): string {
  return `workspace-summary:${workspaceId}`;
}

/** Dedupes concurrent loadAll calls (App mount + screen-focus revalidation). */
let loadAllInflight: Promise<void> | null = null;
let queueWriteInflight: Promise<void> = Promise.resolve();
let queueFlushInflight: Promise<void> | null = null;

function isNetworkFailure(error: unknown): boolean {
  return (
    !(error instanceof ApiError) &&
    (error instanceof TypeError ||
      (error instanceof Error && /network|fetch|offline|connection/i.test(error.message)))
  );
}

async function persistWorkspaceSnapshot(): Promise<void> {
  const userId = useAuthStore.getState().user?.id;
  if (!userId) return;
  const state = useWorkspaceStore.getState();
  await writeOfflineWorkspace(userId, {
    savedAt: Date.now(),
    personalWorkspace: state.personalWorkspace,
    organizations: state.organizations,
    activeWorkspaceId: state.activeWorkspaceId,
    mySpace: state.mySpace,
    dashboard: state.dashboard,
    projects: state.projects,
    tasks: state.tasks,
    boardColumns: Object.fromEntries(
      Array.from(boardColumnsCache.entries()).map(([key, value]) => [key, value.columns]),
    ),
    preferences: state.preferences,
  });
}

async function enqueueTaskEdit(
  userId: string,
  edit: QueuedTaskEdit,
): Promise<QueuedTaskEdit[]> {
  let queued: QueuedTaskEdit[] = [];
  const operation = queueWriteInflight.then(async () => {
    queued = await readQueuedTaskEdits(userId);
    queued = mergeQueuedTaskEdit(queued, edit);
    await writeQueuedTaskEdits(userId, queued);
  });
  queueWriteInflight = operation.then(() => undefined, () => undefined);
  await operation;
  return queued;
}

function applyQueuedEdits(tasks: TaskItem[], edits: QueuedTaskEdit[]): TaskItem[] {
  const byTaskId = new Map(edits.map((edit) => [edit.taskId, edit.patch]));
  return tasks.map((task) => {
    const patch = byTaskId.get(task.id);
    if (!patch) return task;
    const column = patch.boardColumnId
      ? boardColumnsCache
          .get(`${task.projectId}:${task.boardId}`)
          ?.columns.find((item) => item.id === patch.boardColumnId)
      : undefined;
    return {
      ...task,
      ...patch,
      ...(column
        ? {
            columnName: column.name,
            columnType: column.type,
            completedAt:
              column.type === 'DONE'
                ? task.completedAt ?? new Date().toISOString()
                : null,
          }
        : {}),
    };
  });
}

async function queueOfflineTaskEdit(
  task: TaskItem,
  patch: QueuedTaskEdit['patch'],
): Promise<void> {
  const userId = useAuthStore.getState().user?.id;
  if (!userId) throw new Error('You must be signed in to queue offline edits.');
  const queued = await enqueueTaskEdit(userId, {
    taskId: task.id,
    projectId: task.projectId,
    boardId: task.boardId,
    patch,
  });
  const state = useWorkspaceStore.getState();
  const updatedTasks = applyQueuedEdits(state.tasks, queued);
  useWorkspaceStore.setState({
    tasks: updatedTasks,
    pendingTaskEdits: queued.length,
    error: null,
  });
  const workspaceId = task.organizationId ?? state.activeWorkspaceId;
  if (workspaceId) {
    const cacheKey = workspaceSummaryCacheKey(workspaceId);
    const cached = useSummaryCacheStore.getState().getEntry<WorkspaceSummaryCache>(cacheKey);
    if (cached) {
      useSummaryCacheStore.getState().setEntry(cacheKey, {
        ...cached.data,
        tasks: updatedTasks,
      });
    }
  }
  await persistWorkspaceSnapshot().catch((error: unknown) => {
    useWorkspaceStore.setState({
      error: `Could not persist the offline task view: ${
        error instanceof Error ? error.message : 'storage error'
      }`,
    });
  });
}

/** Board-columns cache for TaskDetails' edit menu: instant cached columns
 *  with a background refresh when stale (30s), invalidated on mutations. */
const boardColumnsCache = new Map<string, { columns: BoardColumn[]; fetchedAt: number }>();
const boardColumnsInflight = new Map<string, Promise<BoardColumn[]>>();

function invalidateBoardColumns(projectId: string): void {
  for (const key of Array.from(boardColumnsCache.keys())) {
    if (key.startsWith(`${projectId}:`)) boardColumnsCache.delete(key);
  }
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  loading: false,
  refreshing: false,
  error: null,
  lastLoadedAt: null,

  personalWorkspace: null,
  organizations: [],
  activeWorkspaceId: null,

  mySpace: null,
  dashboard: null,
  projects: [],
  tasks: [],
  notifications: [],
  unreadCount: 0,
  notificationsRealtimeConnected: false,
  notificationsRealtimeConfigured: null,
  preferences: null,
  appearanceTheme: 'System',
  language: 'English',
  localCommentsByTask: {},
  online: true,
  pendingTaskEdits: 0,
  dueDateRemindersEnabled: false,
  offlineHydratedUserId: null,

  hydrateOfflineCache: async (userId) => {
    try {
      const [snapshot, queuedEdits, remindersEnabled] = await Promise.all([
        readOfflineWorkspace(userId),
        readQueuedTaskEdits(userId),
        readDueDateRemindersEnabled(userId),
      ]);
      set({
        pendingTaskEdits: queuedEdits.length,
        dueDateRemindersEnabled: remindersEnabled,
        offlineHydratedUserId: userId,
      });
      if (!snapshot) return;

      for (const [key, columns] of Object.entries(snapshot.boardColumns ?? {})) {
        boardColumnsCache.set(key, { columns, fetchedAt: snapshot.savedAt });
      }
      const tasks = applyQueuedEdits(snapshot.tasks, queuedEdits);
      set({
        personalWorkspace: snapshot.personalWorkspace,
        organizations: snapshot.organizations,
        activeWorkspaceId: snapshot.activeWorkspaceId,
        mySpace: snapshot.mySpace,
        dashboard: snapshot.dashboard,
        projects: snapshot.projects,
        tasks,
        preferences: snapshot.preferences,
        lastLoadedAt: snapshot.savedAt,
      });
      if (snapshot.activeWorkspaceId) {
        useSummaryCacheStore.getState().setEntry<WorkspaceSummaryCache>(
          workspaceSummaryCacheKey(snapshot.activeWorkspaceId),
          {
            dashboard: snapshot.dashboard,
            projects: snapshot.projects,
            tasks,
            preferences: snapshot.preferences,
          },
        );
      }
    } catch (error) {
      set({
        error: `Could not restore offline data: ${
          error instanceof Error ? error.message : 'storage error'
        }`,
      });
    }
  },

  setOnline: (online) => set({ online }),

  flushQueuedTaskEdits: async () => {
    if (!get().online || queueFlushInflight) return queueFlushInflight ?? Promise.resolve();
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    queueFlushInflight = (async () => {
      try {
        await queueWriteInflight;
        let queued = await readQueuedTaskEdits(userId);
        let processed = false;
        while (queued.length > 0 && get().online) {
          const [edit, ...remaining] = queued;
          const { boardColumnId, ...fields } = edit.patch;
          if (Object.keys(fields).length > 0) {
            await tasksApi.update(edit.projectId, edit.boardId, edit.taskId, fields);
          }
          if (boardColumnId) {
            await tasksApi.move(edit.projectId, edit.boardId, edit.taskId, boardColumnId);
          }
          queued = remaining;
          await writeQueuedTaskEdits(userId, queued);
          set({ pendingTaskEdits: queued.length });
          processed = true;
        }
        if (processed && queued.length === 0) {
          await get().loadAll(true, { silent: true });
        }
      } catch (error) {
        set({
          error: `Could not sync offline task edits: ${
            error instanceof Error ? error.message : 'Please try again.'
          }`,
        });
      }
    })().finally(() => {
      queueFlushInflight = null;
    });
    return queueFlushInflight;
  },

  setDueDateRemindersEnabled: async (enabled) => {
    const userId = useAuthStore.getState().user?.id;
    if (!userId) throw new Error('You must be signed in to change reminder settings.');
    await writeDueDateRemindersEnabled(userId, enabled);
    set({ dueDateRemindersEnabled: enabled });
  },

  loadAll: async (isRefresh = false, opts) => {
    // Deduped: focus/AppState revalidation racing a mount or pull-to-refresh
    // shares the single in-flight request. Cached state stays on screen
    // throughout (silent) — this is the SWR background revalidation.
    if (loadAllInflight) return loadAllInflight;
    loadAllInflight = (async () => {
      if (opts?.silent) {
        set({ error: null });
      } else {
        set(isRefresh ? { refreshing: true, error: null } : { loading: true, error: null });
      }
      try {
        const wsRes = await workspaceApi.listWorkspaces();
        const personal = wsRes.personal;
        const orgs = wsRes.organizations ?? [];

        const currentActive =
          get().activeWorkspaceId ?? (await storageGet(ACTIVE_WORKSPACE_KEY));
        const validIds = new Set([
          ...(personal ? [personal.id] : []),
          ...orgs.map((o) => o.organization.id),
        ]);
        const nextActiveId =
          currentActive && validIds.has(currentActive)
            ? currentActive
            : personal?.id ?? orgs[0]?.organization.id ?? null;

        if (nextActiveId) {
          void storageSet(ACTIVE_WORKSPACE_KEY, nextActiveId);
        }

        const filter = getWorkspaceFilter(nextActiveId, personal);

        // Phase 1: Critical data (workspace list + dashboard) - show UI fast.
        const [mySpaceRes, dashRes] = await Promise.all([
          tasksApi.mySpace().catch(() => null),
          tasksApi.dashboard(filter).catch(() => null),
        ]);

        const projSource = dashRes?.projects ?? [];
        const fallbackPersonalProjs =
          projSource.length === 0 && mySpaceRes?.personalProjects
            ? mySpaceRes.personalProjects.map((p) => ({
                ...p,
                taskCount: mySpaceRes.personalTasks.filter((t) => t.projectId === p.id).length,
              }))
            : projSource;

        const tasksSource = dashRes?.tasks ?? [
          ...(mySpaceRes?.personalTasks ?? []),
          ...(mySpaceRes?.assignedOrgTasks ?? []),
        ];

        // Early commit: workspace list + dashboard visible immediately.
        if (nextActiveId) {
          useSummaryCacheStore.getState().setEntry<WorkspaceSummaryCache>(
            workspaceSummaryCacheKey(nextActiveId),
            {
              dashboard: dashRes,
              projects: fallbackPersonalProjs,
              tasks: tasksSource,
              preferences: get().preferences,
            },
          );
        }

        set({
          personalWorkspace: personal,
          organizations: orgs,
          activeWorkspaceId: nextActiveId,
          mySpace: mySpaceRes,
          dashboard: dashRes,
          projects: fallbackPersonalProjs,
          tasks: tasksSource,
          loading: false,
          refreshing: false,
          lastLoadedAt: Date.now(),
        });
        await persistWorkspaceSnapshot();

        // Phase 2: Deferred data (notifications + preferences) - non-blocking.
        void (async () => {
          try {
            const [notifRes, prefsRes] = await Promise.all([
              notificationsApi.list(1, 30).catch(() => ({ data: [], unreadCount: 0 })),
              notificationsApi
                .getPreferences(
                  nextActiveId && personal?.id !== nextActiveId ? nextActiveId : undefined,
                )
                .catch(() => null),
            ]);

            const fetchedIds = new Set(notifRes.data.map((n) => n.id));
            const newestFetchedAt = notifRes.data[0]
              ? Date.parse(notifRes.data[0].createdAt)
              : Number.NEGATIVE_INFINITY;
            const missedRealtime = get().notifications.filter(
              (n) =>
                !fetchedIds.has(n.id) &&
                (Number.isNaN(newestFetchedAt) || Date.parse(n.createdAt) > newestFetchedAt),
            );
            const mergedNotifications = [...missedRealtime, ...notifRes.data];
            const mergedUnreadCount =
              notifRes.unreadCount + missedRealtime.filter((n) => !n.readAt).length;

            if (nextActiveId) {
              useSummaryCacheStore.getState().setEntry<WorkspaceSummaryCache>(
                workspaceSummaryCacheKey(nextActiveId),
                {
                  dashboard: get().dashboard,
                  projects: get().projects,
                  tasks: get().tasks,
                  preferences: prefsRes,
                },
              );
            }

            set({
              notifications: mergedNotifications,
              unreadCount: mergedUnreadCount,
              preferences: prefsRes,
            });
            void persistWorkspaceSnapshot().catch((error: unknown) => {
              set({
                error: `Could not persist offline workspace data: ${
                  error instanceof Error ? error.message : 'storage error'
                }`,
              });
            });

            // Play notification sound when new unread notifications arrive
            const hasNewUnread = missedRealtime.some((n) => !n.readAt);
            if (hasNewUnread) {
              void playNotificationSound();
            }
          } catch {
            // Ignore deferred load failures; SWR will retry on focus.
          }
        })();
      } catch (err) {
        set({
          loading: false,
          refreshing: false,
          error: err instanceof Error ? err.message : 'Failed to load workspace',
        });
      }
    })().finally(() => {
      loadAllInflight = null;
    });
    return loadAllInflight;
  },

  revalidateIfStale: async () => {
    const { lastLoadedAt, loadAll } = get();
    if (!lastLoadedAt || Date.now() - lastLoadedAt > WORKSPACE_REVALIDATE_STALE_MS) {
      await loadAll(true, { silent: true });
    }
  },

  selectWorkspace: async (workspaceId: string) => {
    set({ activeWorkspaceId: workspaceId, refreshing: true });
    void storageSet(ACTIVE_WORKSPACE_KEY, workspaceId);
    // SWR: show this workspace's previously fetched payload instantly, then
    // revalidate in the background and replace it with fresh data.
    const cachedSummary = useSummaryCacheStore
      .getState()
      .getEntry<WorkspaceSummaryCache>(workspaceSummaryCacheKey(workspaceId));
    if (cachedSummary) {
      set({
        dashboard: cachedSummary.data.dashboard,
        projects: cachedSummary.data.projects,
        tasks: cachedSummary.data.tasks,
        preferences: cachedSummary.data.preferences,
      });
    }
    const personal = get().personalWorkspace;
    const filter = getWorkspaceFilter(workspaceId, personal);
    try {
      const [dashRes, prefsRes] = await Promise.all([
        tasksApi.dashboard(filter),
        notificationsApi
          .getPreferences(personal?.id !== workspaceId ? workspaceId : undefined)
          .catch(() => get().preferences),
      ]);
      useSummaryCacheStore.getState().setEntry<WorkspaceSummaryCache>(
        workspaceSummaryCacheKey(workspaceId),
        {
          dashboard: dashRes,
          projects: dashRes.projects,
          tasks: dashRes.tasks,
          preferences: prefsRes,
        },
      );
      set({
        dashboard: dashRes,
        projects: dashRes.projects,
        tasks: dashRes.tasks,
        preferences: prefsRes,
        refreshing: false,
      });
    } catch (err) {
      set({
        refreshing: false,
        error: err instanceof Error ? err.message : 'Could not switch workspace',
      });
    }
  },

  createOrganization: async ({ name, description }) => {
    const trimmed = name.trim();
    if (!trimmed) {
      set({ error: 'Organization name is required' });
      return null;
    }
    try {
      const created = await workspaceApi.createOrganization(
        trimmed,
        description?.trim() || undefined,
      );
      await get().loadAll(true);
      await get().selectWorkspace(created.id);
      return created;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to create organization' });
      return null;
    }
  },

  updateOrganization: async ({ organizationId, name, description }: {
    organizationId: string;
    name?: string;
    description?: string;
  }) => {
    try {
      const updated = await workspaceApi.updateOrganization(organizationId, {
        name: name?.trim() || undefined,
        description: description?.trim() || undefined,
      });
      await get().loadAll(true);
      return updated;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to update organization' });
      return null;
    }
  },

  deleteOrganization: async (organizationId: string) => {
    try {
      await workspaceApi.deleteOrganization(organizationId);
      await get().loadAll(true);
      // If we deleted the active workspace, switch to personal or first org
      const { activeWorkspaceId, personalWorkspace, organizations } = get();
      if (activeWorkspaceId === organizationId) {
        const nextId = personalWorkspace?.id ?? organizations[0]?.organization.id ?? null;
        if (nextId) {
          await get().selectWorkspace(nextId);
        }
      }
      return true;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to delete organization' });
      return false;
    }
  },

  createProject: async ({ name, status, description, memberIds }) => {
    const targetOrgId =
      get().activeWorkspaceId ??
      get().personalWorkspace?.id ??
      get().organizations[0]?.organization.id;
    if (!targetOrgId) {
      set({ error: 'No workspace available' });
      return null;
    }
    try {
      const created = await projectsApi.create(targetOrgId, {
        name: name.trim(),
        status,
        description: description?.trim() || undefined,
      });
      if (memberIds && memberIds.length > 0) {
        await Promise.allSettled(
          memberIds.map((userId) => projectsApi.addMember(created.id, { userId })),
        );
      }
      await get().loadAll(true);
      return created;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to create project' });
      return null;
    }
  },

  createTaskInProject: async ({ projectId, title, description, priority, startDate, dueDate, assigneeId }) => {
    try {
      // No explicit project (e.g. Personal workspace with no projects yet):
      // fall back to the active workspace's first project, or create one.
      let targetProjectId: string | undefined = projectId || get().projects[0]?.id;
      if (!targetProjectId) {
        const createdProject = await get().createProject({
          name: 'Personal',
          status: 'Active',
        });
        targetProjectId = createdProject?.id;
      }
      if (!targetProjectId) {
        set({ error: 'No workspace available to create the task in' });
        return null;
      }
      const ws = await projectsApi.getWorkspace(targetProjectId);
      const board = ws.boards.find((b) => b.isDefault) ?? ws.boards[0];
      if (!board) {
        set({ error: 'No board found in project' });
        return null;
      }
      const todoCol =
        board.columns.find((c) => c.type === 'TODO') ?? board.columns[0];
      if (!todoCol) {
        set({ error: 'No column found on board' });
        return null;
      }
      const created = await tasksApi.create(targetProjectId, board.id, {
        title: title.trim(),
        description: description?.trim() || undefined,
        boardColumnId: todoCol.id,
        priority,
        startDate: startDate?.trim() || undefined,
        dueDate: dueDate?.trim() || undefined,
        assigneeId: assigneeId?.trim() || undefined,
      });
      await get().loadAll(true);
      return created;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to create task' });
      return null;
    }
  },

  toggleTaskDone: async (task) => {
    try {
      let columns = boardColumnsCache.get(`${task.projectId}:${task.boardId}`)?.columns;
      if (!columns && get().online) {
        const ws = await projectsApi.getWorkspace(task.projectId);
        const board = ws.boards.find((b) => b.id === task.boardId) ?? ws.boards[0];
        columns = board?.columns;
        if (columns) {
          boardColumnsCache.set(`${task.projectId}:${task.boardId}`, {
            columns,
            fetchedAt: Date.now(),
          });
        }
      }
      if (!columns) {
        set({ error: 'Task status is unavailable offline until this board has been loaded.' });
        return;
      }
      const isDone = task.columnType === 'DONE';
      const targetCol: BoardColumn | undefined = isDone
        ? columns.find((c) => c.type === 'TODO') ?? columns[0]
        : columns.find((c) => c.type === 'DONE');
      if (!targetCol || targetCol.id === task.boardColumnId) return;
      if (!get().online) {
        await queueOfflineTaskEdit(task, { boardColumnId: targetCol.id });
        return;
      }
      await tasksApi.move(task.projectId, task.boardId, task.id, targetCol.id);
      invalidateBoardColumns(task.projectId);
      await get().loadAll(true);
    } catch (error) {
      if (isNetworkFailure(error)) {
        const columns = boardColumnsCache.get(`${task.projectId}:${task.boardId}`)?.columns;
        const isDone = task.columnType === 'DONE';
        const targetColumn = isDone
          ? columns?.find((column) => column.type === 'TODO') ?? columns?.[0]
          : columns?.find((column) => column.type === 'DONE');
        if (targetColumn && targetColumn.id !== task.boardColumnId) {
          try {
            await queueOfflineTaskEdit(task, { boardColumnId: targetColumn.id });
            return;
          } catch (queueError) {
            set({
              error: `Could not save this task change offline: ${
                queueError instanceof Error ? queueError.message : 'storage error'
              }`,
            });
            return;
          }
        }
      }
      set({
        error: error instanceof Error ? error.message : 'Could not change task status.',
      });
    }
  },

  getTaskBoardColumns: async (task) => {
    const cacheKey = `${task.projectId}:${task.boardId}`;
    const cached = boardColumnsCache.get(cacheKey);
    if (!cached && !get().online) {
      const userId = useAuthStore.getState().user?.id;
      if (!userId) return [];
      try {
        const offlineProject = await readOfflineProject(userId, task.projectId);
        if (!offlineProject) return [];
        const board = offlineProject.boards.find((item) => item.id === task.boardId);
        if (!board) return [];
        boardColumnsCache.set(cacheKey, {
          columns: board.columns,
          fetchedAt: offlineProject.savedAt,
        });
        return board.columns;
      } catch (error) {
        set({
          error: `Could not restore offline board columns: ${
            error instanceof Error ? error.message : 'storage error'
          }`,
        });
        return [];
      }
    }
    const fetchFresh = async (): Promise<BoardColumn[]> => {
      const inflight = boardColumnsInflight.get(cacheKey);
      if (inflight) return inflight;
      const promise = (async () => {
        try {
          const ws = await projectsApi.getWorkspace(task.projectId);
          const board = ws.boards.find((b) => b.id === task.boardId) ?? ws.boards[0];
          const columns = board?.columns ?? [];
          boardColumnsCache.set(cacheKey, { columns, fetchedAt: Date.now() });
        void persistWorkspaceSnapshot().catch((error: unknown) => {
          set({
            error: `Could not persist offline board data: ${
              error instanceof Error ? error.message : 'storage error'
            }`,
          });
        });
          return columns;
        } catch {
          return cached?.columns ?? [];
        } finally {
          boardColumnsInflight.delete(cacheKey);
        }
      })();
      boardColumnsInflight.set(cacheKey, promise);
      return promise;
    };
    // SWR: fresh-enough cache returns instantly; stale cache returns
    // instantly too while a background fetch refreshes it for the next open.
    if (cached && Date.now() - cached.fetchedAt < WORKSPACE_REVALIDATE_STALE_MS) {
      return cached.columns;
    }
    if (cached) {
      void fetchFresh();
      return cached.columns;
    }
    return fetchFresh();
  },

  updateTask: async (task, patch) => {
    const queuedPatch: QueuedTaskEdit['patch'] = {};
    if (patch.title !== undefined) queuedPatch.title = patch.title;
    if (patch.description !== undefined) queuedPatch.description = patch.description;
    if (patch.priority !== undefined) queuedPatch.priority = patch.priority;
    if (patch.dueDate !== undefined) queuedPatch.dueDate = patch.dueDate;
    if (patch.boardColumnId !== undefined) queuedPatch.boardColumnId = patch.boardColumnId;

    if (!get().online) {
      try {
        await queueOfflineTaskEdit(task, queuedPatch);
        return true;
      } catch (err) {
        set({
          error: `Could not save this task change offline: ${
            err instanceof Error ? err.message : 'storage error'
          }`,
        });
        return false;
      }
    }

    try {
      const input: {
        title?: string;
        description?: string | null;
        priority?: TaskPriority;
        dueDate?: string | null;
      } = {};
      if (patch.title !== undefined) input.title = patch.title;
      if (patch.description !== undefined) input.description = patch.description;
      if (patch.priority !== undefined) input.priority = patch.priority;
      if (patch.dueDate !== undefined) input.dueDate = patch.dueDate;

      if (Object.keys(input).length > 0) {
        await tasksApi.update(task.projectId, task.boardId, task.id, input);
      }

      if (patch.boardColumnId && patch.boardColumnId !== task.boardColumnId) {
        await tasksApi.move(
          task.projectId,
          task.boardId,
          task.id,
          patch.boardColumnId,
        );
      }

      invalidateBoardColumns(task.projectId);
      await get().loadAll(true);
      return true;
    } catch (err) {
      if (isNetworkFailure(err)) {
        try {
          await queueOfflineTaskEdit(task, queuedPatch);
          return true;
        } catch (queueError) {
          set({
            error: `Could not save this task change offline: ${
              queueError instanceof Error ? queueError.message : 'storage error'
            }`,
          });
          return false;
        }
      }
      set({ error: err instanceof Error ? err.message : 'Failed to update task' });
      return false;
    }
  },

  deleteTask: async (task) => {
    try {
      await tasksApi.remove(task.projectId, task.boardId, task.id);
      invalidateBoardColumns(task.projectId);
      await get().loadAll(true);
      return true;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to delete task' });
      return false;
    }
  },

  addTaskComment: (taskId, authorName, text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    set((state) => ({
      localCommentsByTask: {
        ...state.localCommentsByTask,
        [taskId]: [
          {
            id: `${Date.now()}`,
            authorName,
            text: trimmed,
            createdAtLabel: 'Just now',
          },
          ...(state.localCommentsByTask[taskId] ?? []),
        ],
      },
    }));
  },

  markNotificationRead: async (id) => {
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n,
      ),
      unreadCount: Math.max(
        0,
        state.unreadCount -
          (state.notifications.some((n) => n.id === id && !n.readAt) ? 1 : 0),
      ),
    }));
    try {
      await notificationsApi.markRead(id);
    } catch {
      // keep optimistic UI
    }
  },

  markAllNotificationsRead: async () => {
    const now = new Date().toISOString();
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, readAt: n.readAt ?? now })),
      unreadCount: 0,
    }));
    try {
      await notificationsApi.markAllRead();
    } catch {
      // ignore
    }
  },

  clearAllNotifications: async () => {
    const prev = get().notifications;
    const prevUnread = get().unreadCount;
    set({ notifications: [], unreadCount: 0 });
    try {
      await notificationsApi.clearAll();
    } catch {
      set({ notifications: prev, unreadCount: prevUnread });
    }
  },

  connectNotificationsRealtime: async (userId) => {
    if (!userId) return;
    if (subscribedUserId === userId && realtimeClient) return;

    teardownNotificationsRealtime();
    subscribedUserId = userId;

    try {
      const probe = await notificationsApi.createAblyToken();
      if (subscribedUserId !== userId) return;
      if (!probe.configured || !probe.tokenRequest) {
        subscribedUserId = null;
        set({ notificationsRealtimeConfigured: false, notificationsRealtimeConnected: false });
        return;
      }

      set({ notificationsRealtimeConfigured: true });

      const client = createClient({
        clientId: probe.clientId || userId,
        authCallback: async (_tokenParams, callback) => {
          try {
            const res = await notificationsApi.createAblyToken();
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

      const onConnectionState = (state: string) => {
        if (realtimeClient !== client) return;
        set({ notificationsRealtimeConnected: state === 'connected' });
      };
      client.connection.on('connected', () => onConnectionState('connected'));
      client.connection.on('disconnected', () => onConnectionState('disconnected'));
      client.connection.on('suspended', () => onConnectionState('suspended'));
      client.connection.on('failed', () => onConnectionState('failed'));
      client.connection.on('closed', () => onConnectionState('closed'));

      const channel = client.channels.get(`user:${userId}:notifications`);
      await channel.subscribe('notification', (msg) => {
        if (realtimeClient !== client) return;
        const payload = asRecord(msg.data);
        const rawNotification = payload ? asRecord(payload.notification) : null;
        if (!rawNotification) return;
        const incoming = toNotificationItem(rawNotification, userId);
        if (!incoming) return;
        const payloadUnread =
          payload && typeof payload.unreadCount === 'number' ? payload.unreadCount : null;

        set((state) => {
          const exists = state.notifications.some((n) => n.id === incoming.id);
          return {
            notifications: exists
              ? state.notifications.map((n) => (n.id === incoming.id ? incoming : n))
              : [incoming, ...state.notifications],
            unreadCount:
              payloadUnread !== null
                ? payloadUnread
                : state.unreadCount + (exists || incoming.readAt ? 0 : 1),
          };
        });
      });
    } catch {
      if (subscribedUserId === userId) {
        subscribedUserId = null;
        set({ notificationsRealtimeConfigured: false, notificationsRealtimeConnected: false });
      }
    }
  },

  disconnectNotificationsRealtime: () => {
    teardownNotificationsRealtime();
    set({ notificationsRealtimeConnected: false, notificationsRealtimeConfigured: null });
  },

  updatePreferences: async (patch) => {
    const personalId = get().personalWorkspace?.id;
    const activeId = get().activeWorkspaceId;
    const orgId = activeId && activeId !== personalId ? activeId : undefined;
    const prev = get().preferences;
    if (prev) {
      // Optimistic nested merge mirroring the API response shape.
      const effectivePreferences = { ...prev.effectivePreferences };
      if (patch.preferences) {
        for (const [category, override] of Object.entries(patch.preferences)) {
          const current = effectivePreferences[category as NotificationCategory];
          if (current) {
            effectivePreferences[category as NotificationCategory] = {
              ...current,
              ...(typeof override?.inApp === 'boolean' ? { inApp: override.inApp } : {}),
              ...(typeof override?.email === 'boolean' ? { email: override.email } : {}),
            };
          }
        }
      }
      set({
        preferences: {
          ...prev,
          effectivePreferences,
          dnd: {
            ...prev.dnd,
            ...(patch.dndEnabled !== undefined ? { enabled: patch.dndEnabled } : {}),
            ...(patch.dndStartTime ? { startTime: patch.dndStartTime } : {}),
            ...(patch.dndEndTime ? { endTime: patch.dndEndTime } : {}),
            ...(patch.dndTimezone ? { timezone: patch.dndTimezone } : {}),
            ...(patch.dndDays ? { days: patch.dndDays } : {}),
            ...(patch.dndDisableEmail !== undefined
              ? { disableEmail: patch.dndDisableEmail }
              : {}),
          },
        },
      });
    }
    try {
      const updated = await notificationsApi.updatePreferences(patch, orgId);
      set({ preferences: updated });
      return true;
    } catch {
      if (prev) set({ preferences: prev });
      return false;
    }
  },

  pauseNotifications: async (preset) => {
    const personalId = get().personalWorkspace?.id;
    const activeId = get().activeWorkspaceId;
    const orgId = activeId && activeId !== personalId ? activeId : undefined;
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
      const updated = await notificationsApi.pause(preset, orgId, timezone);
      set({ preferences: updated });
      return true;
    } catch {
      return false;
    }
  },

  refreshPreferences: async () => {
    const personalId = get().personalWorkspace?.id;
    const activeId = get().activeWorkspaceId;
    const orgId = activeId && activeId !== personalId ? activeId : undefined;
    try {
      const updated = await notificationsApi.getPreferences(orgId);
      set({ preferences: updated });
      return updated;
    } catch {
      return get().preferences;
    }
  },

  setAppearanceTheme: (appearanceTheme) => {
    set({ appearanceTheme });
    void storageSet(APPEARANCE_THEME_KEY, appearanceTheme);
  },

  hydrateAppearanceTheme: async () => {
    const stored = await storageGet(APPEARANCE_THEME_KEY);
    if (stored === 'System' || stored === 'Light' || stored === 'Dark') {
      set({ appearanceTheme: stored });
    }
  },
  setLanguage: (language) => set({ language }),

  reset: () => {
    teardownNotificationsRealtime();
    void storageRemove(ACTIVE_WORKSPACE_KEY);
    boardColumnsCache.clear();
    boardColumnsInflight.clear();
    loadAllInflight = null;
    useSummaryCacheStore.getState().reset();
    set({
      personalWorkspace: null,
      organizations: [],
      activeWorkspaceId: null,
      mySpace: null,
      dashboard: null,
      projects: [],
      tasks: [],
      notifications: [],
      unreadCount: 0,
      notificationsRealtimeConnected: false,
      notificationsRealtimeConfigured: null,
      preferences: null,
      error: null,
      lastLoadedAt: null,
      online: true,
      pendingTaskEdits: 0,
      dueDateRemindersEnabled: false,
      offlineHydratedUserId: null,
    });
  },
}));

/**
 * Play a notification sound when a new notification arrives.
 * Uses expo-notifications to present a local notification with sound
 * (Android requires a notification channel configured with sound).
 */
async function playNotificationSound() {
  try {
    // Present a local notification with sound so the user hears an alert
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'New Notification',
        body: 'You have a new notification',
        sound: 'default',
      },
      trigger: null, // fire immediately
    });
  } catch {
    // Silently ignore sound failures (permissions may not be granted)
  }
}
