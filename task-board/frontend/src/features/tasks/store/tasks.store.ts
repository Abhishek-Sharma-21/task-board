import { create } from 'zustand';
import {
  dedupeInflight,
  isCacheHit,
  useSummaryCacheStore,
  type CacheEntry,
} from '../../../lib/swr-cache';
import { toast } from '../../../store/toast.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { tasksApi } from '../api/tasks.api';
import type {
  Task,
  CreateTaskInput,
  UpdateTaskInput,
  MoveTaskInput,
  AssignTaskInput,
  TaskLabel,
  CreateTaskLabelInput,
  AssignTaskLabelsInput,
  AddTaskDependencyInput,
} from '../types/task.types';

function applyOptimisticMove(
  tasks: Task[],
  taskId: string,
  targetColumnId: string,
  targetPosition?: number,
): { nextTasks: Task[]; movedTitle: string; changedColumn: boolean } | null {
  const movingTask = tasks.find((t) => t.id === taskId);
  if (!movingTask) return null;

  const sourceColumnId = movingTask.boardColumnId;
  const changedColumn = sourceColumnId !== targetColumnId;

  const targetSiblings = tasks
    .filter((t) => t.boardColumnId === targetColumnId && t.id !== taskId)
    .sort((a, b) => a.position - b.position);

  const insertIndex =
    targetPosition === undefined
      ? targetSiblings.length
      : Math.max(0, Math.min(targetPosition, targetSiblings.length));

  const updatedTarget: Task[] = [
    ...targetSiblings.slice(0, insertIndex),
    { ...movingTask, boardColumnId: targetColumnId },
    ...targetSiblings.slice(insertIndex),
  ].map((t, index) => ({ ...t, position: index }));

  const targetById = new Map(updatedTarget.map((t) => [t.id, t]));

  let sourceById = new Map<string, Task>();
  if (changedColumn) {
    const remainingSource = tasks
      .filter((t) => t.boardColumnId === sourceColumnId && t.id !== taskId)
      .sort((a, b) => a.position - b.position)
      .map((t, index) => ({ ...t, position: index }));
    sourceById = new Map(remainingSource.map((t) => [t.id, t]));
  }

  return {
    nextTasks: tasks.map((t) => targetById.get(t.id) ?? sourceById.get(t.id) ?? t),
    movedTitle: movingTask.title,
    changedColumn,
  };
}

interface TaskState {
  activeBoardId: string | null;
  tasks: Task[];
  currentTask: Task | null;
  labels: TaskLabel[];
  loading: boolean;
  revalidating: boolean;
  labelsLoading: boolean;
  creating: boolean;
  updating: boolean;
  deleting: boolean;
  moving: boolean;
  error: string | null;
  tasksCache: Record<string, CacheEntry<Task[]>>;
  labelsCache: Record<string, CacheEntry<TaskLabel[]>>;
  hydrateBoardWorkspace: (
    projectId: string,
    boardId: string,
    tasks: Task[],
    labels: TaskLabel[],
  ) => void;
  fetchTasks: (
    projectId: string,
    boardId: string,
    boardColumnId?: string,
    force?: boolean,
  ) => Promise<void>;
  fetchTaskById: (
    projectId: string,
    boardId: string,
    taskId: string,
  ) => Promise<Task | null>;
  createTask: (
    projectId: string,
    boardId: string,
    input: CreateTaskInput,
  ) => Promise<Task | null>;
  updateTask: (
    projectId: string,
    boardId: string,
    taskId: string,
    input: UpdateTaskInput,
  ) => Promise<Task | null>;
  deleteTask: (
    projectId: string,
    boardId: string,
    taskId: string,
  ) => Promise<boolean>;
  moveTask: (
    projectId: string,
    boardId: string,
    taskId: string,
    input: MoveTaskInput,
  ) => Promise<Task | null>;
  assignTask: (
    projectId: string,
    boardId: string,
    taskId: string,
    input: AssignTaskInput,
  ) => Promise<Task | null>;
  unassignTask: (
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
  ) => Promise<Task | null>;
  fetchLabels: (projectId: string, boardId: string, force?: boolean) => Promise<void>;
  createLabel: (
    projectId: string,
    boardId: string,
    input: CreateTaskLabelInput,
  ) => Promise<TaskLabel | null>;
  updateLabel: (
    projectId: string,
    boardId: string,
    labelId: string,
    input: { name?: string; color?: string },
  ) => Promise<TaskLabel | null>;
  deleteLabel: (
    projectId: string,
    boardId: string,
    labelId: string,
  ) => Promise<boolean>;
  assignLabels: (
    projectId: string,
    boardId: string,
    taskId: string,
    input: AssignTaskLabelsInput,
  ) => Promise<Task | null>;
  unassignLabel: (
    projectId: string,
    boardId: string,
    taskId: string,
    labelId: string,
  ) => Promise<Task | null>;
  addDependency: (
    projectId: string,
    boardId: string,
    taskId: string,
    input: AddTaskDependencyInput,
  ) => Promise<Task | null>;
  removeDependency: (
    projectId: string,
    boardId: string,
    taskId: string,
    dependsOnTaskId: string,
  ) => Promise<Task | null>;
  setError: (message: string | null) => void;
  clearError: () => void;
  reset: () => void;
}

function token() {
  return useAuthStore.getState().accessToken;
}

function message(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

const inflightTaskRequests = new Map<string, Promise<unknown>>();

function buildTasksKey(projectId: string, boardId: string) {
  return `${projectId}::${boardId}`;
}

function updateCachedTasks(
  tasksCache: Record<string, CacheEntry<Task[]>>,
  projectId: string,
  boardId: string,
  nextTasks: Task[],
) {
  return {
    ...tasksCache,
    [buildTasksKey(projectId, boardId)]: {
      data: nextTasks,
      fetchedAt: Date.now(),
    },
  };
}

export const useTaskStore = create<TaskState>((set, get) => ({
  activeBoardId: null,
  tasks: [],
  currentTask: null,
  labels: [],
  loading: false,
  revalidating: false,
  labelsLoading: false,
  creating: false,
  updating: false,
  deleting: false,
  moving: false,
  error: null,
  tasksCache: {},
  labelsCache: {},

  setError: (message) => set({ error: message }),
  clearError: () => set({ error: null }),

  reset: () =>
    set({
      activeBoardId: null,
      tasks: [],
      currentTask: null,
      labels: [],
      loading: false,
      revalidating: false,
      labelsLoading: false,
      creating: false,
      updating: false,
      deleting: false,
      moving: false,
      error: null,
      tasksCache: {},
      labelsCache: {},
    }),

  hydrateBoardWorkspace: (projectId, boardId, tasks, labels) =>
    set((s) => ({
      activeBoardId: boardId,
      tasks,
      labels,
      loading: false,
      labelsLoading: false,
      revalidating: false,
      error: null,
      tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, tasks),
      labelsCache: {
        ...s.labelsCache,
        [projectId]: { data: labels, fetchedAt: Date.now() },
      },
    })),

  fetchTasks: async (projectId, boardId, boardColumnId, force = false) => {
    const isSameBoard = get().activeBoardId === boardId;
    const cacheKey = buildTasksKey(projectId, boardId);
    const cached = !boardColumnId ? get().tasksCache[cacheKey] : undefined;
    const hasFreshCache = !force && isCacheHit(cached);

    if (hasFreshCache) {
      set({
        activeBoardId: boardId,
        tasks: cached.data,
        loading: false,
        revalidating: true,
        error: null,
        ...(isSameBoard ? {} : { currentTask: null }),
      });
    } else {
      set({
        activeBoardId: boardId,
        loading: true,
        revalidating: false,
        error: null,
        ...(isSameBoard ? {} : { tasks: [], currentTask: null }),
      });
    }

    try {
      const authToken = token();
      const tasks = await (boardColumnId
        ? tasksApi.list(projectId, boardId, authToken)
        : dedupeInflight(
            inflightTaskRequests,
            `tasks:${cacheKey}:${authToken ?? 'anon'}`,
            () => tasksApi.list(projectId, boardId, authToken),
          ));
      set((s) => ({
        ...(!boardColumnId
          ? { tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, tasks) }
          : {}),
        ...(s.activeBoardId === boardId
          ? { tasks, loading: false, revalidating: false }
          : {}),
      }));
    } catch (err) {
      set((s) =>
        s.activeBoardId === boardId
          ? {
              loading: false,
              revalidating: false,
              ...(hasFreshCache ? {} : { error: message(err, 'Failed to load tasks') }),
            }
          : {},
      );
    }
  },

  fetchTaskById: async (projectId, boardId, taskId) => {
    set({ loading: true, error: null });
    try {
      const task = await tasksApi.getById(projectId, boardId, taskId, token());
      set({ currentTask: task, loading: false });
      return task;
    } catch (err) {
      set({ loading: false, error: message(err, 'Failed to load task') });
      return null;
    }
  },

  createTask: async (projectId, boardId, input) => {
    set({ creating: true, error: null });
    try {
      const task = await tasksApi.create(projectId, boardId, input, token());
      set((s) => {
        const shouldInsert = !s.activeBoardId || s.activeBoardId === boardId;
        const alreadyPresent = s.tasks.some((t) => t.id === task.id);
        const baseTasks = s.tasks.map((t) =>
          task.parentTaskId && t.id === task.parentTaskId
            ? {
                ...t,
                subtasks: [
                  ...t.subtasks,
                  {
                    id: task.id,
                    title: task.title,
                    priority: task.priority,
                    boardColumnId: task.boardColumnId,
                    position: task.position,
                  },
                ],
              }
            : t,
        );
        const nextTasks = shouldInsert && !alreadyPresent ? [task, ...baseTasks] : baseTasks;
        return {
          creating: false,
          tasks: nextTasks,
          currentTask: task,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Task created', task.title);
      return task;
    } catch (err) {
      const errMsg = message(err, 'Failed to create task');
      set({ creating: false, error: errMsg });
      toast.error('Failed to create task', errMsg);
      return null;
    }
  },

  updateTask: async (projectId, boardId, taskId, input) => {
    const previousTasks = get().tasks;
    const previousCurrentTask = get().currentTask;
    set((s) => ({
      updating: true,
      error: null,
      tasks: s.tasks.map((t) =>
        t.id === taskId ? { ...t, ...input } : t,
      ),
      currentTask:
        s.currentTask?.id === taskId ? { ...s.currentTask, ...input } : s.currentTask,
    }));
    try {
      const task = await tasksApi.update(
        projectId,
        boardId,
        taskId,
        input,
        token(),
      );
      set((s) => {
        const nextTasks = s.tasks.map((t) => (t.id === taskId ? task : t));
        return {
          updating: false,
          tasks: nextTasks,
          currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Task updated', task.title);
      return task;
    } catch (err) {
      const errMsg = message(err, 'Failed to update task');
      set({
        updating: false,
        tasks: previousTasks,
        currentTask: previousCurrentTask,
        error: errMsg,
      });
      toast.error('Failed to update task', errMsg);
      return null;
    }
  },

  deleteTask: async (projectId, boardId, taskId) => {
    set({ deleting: true, error: null });
    try {
      await tasksApi.remove(projectId, boardId, taskId, token());
      set((s) => {
        const nextTasks = s.tasks
          .filter((t) => t.id !== taskId && t.parentTaskId !== taskId)
          .map((t) => ({
            ...t,
            subtasks: t.subtasks.filter((sub) => sub.id !== taskId),
            dependencies: t.dependencies.filter((d) => d.dependsOnTaskId !== taskId),
          }));
        return {
          deleting: false,
          tasks: nextTasks,
          currentTask: s.currentTask?.id === taskId ? null : s.currentTask,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Task deleted');
      return true;
    } catch (err) {
      const errMsg = message(err, 'Failed to delete task');
      set({ deleting: false, error: errMsg });
      toast.error('Failed to delete task', errMsg);
      return false;
    }
  },

  moveTask: async (projectId, boardId, taskId, input) => {
    const previousTasks = get().tasks;
    const optimistic = applyOptimisticMove(
      previousTasks,
      taskId,
      input.boardColumnId,
      input.position,
    );
    set((s) => ({
      moving: true,
      error: null,
      tasks:
        optimistic?.nextTasks ??
        s.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                boardColumnId: input.boardColumnId,
                position: input.position ?? t.position,
              }
            : t,
        ),
    }));
    try {
      const task = await tasksApi.move(
        projectId,
        boardId,
        taskId,
        input,
        token(),
      );
      set((s) => {
        const nextTasks = s.tasks.map((t) => (t.id === taskId ? task : t));
        return {
          moving: false,
          tasks: nextTasks,
          currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      useSummaryCacheStore.getState().invalidateAll();
      if (optimistic?.changedColumn) {
        toast.success('Task moved', task.title, 2200);
      }
      return task;
    } catch (err) {
      const errMsg = message(err, 'Failed to move task');
      set({
        moving: false,
        tasks: previousTasks,
        error: errMsg,
      });
      toast.error('Could not move task', errMsg);
      return null;
    }
  },

  assignTask: async (projectId, boardId, taskId, input) => {
    set({ updating: true, error: null });
    try {
      const task = await tasksApi.assign(
        projectId,
        boardId,
        taskId,
        input,
        token(),
      );
      set((s) => {
        const nextTasks = s.tasks.map((t) => (t.id === taskId ? task : t));
        return {
          updating: false,
          tasks: nextTasks,
          currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Assignees updated');
      return task;
    } catch (err) {
      const errMsg = message(err, 'Failed to assign task');
      set({ updating: false, error: errMsg });
      toast.error('Failed to assign task', errMsg);
      return null;
    }
  },

  unassignTask: async (projectId, boardId, taskId, userId) => {
    set({ updating: true, error: null });
    try {
      const task = await tasksApi.unassign(
        projectId,
        boardId,
        taskId,
        userId,
        token(),
      );
      set((s) => {
        const nextTasks = s.tasks.map((t) => (t.id === taskId ? task : t));
        return {
          updating: false,
          tasks: nextTasks,
          currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      useSummaryCacheStore.getState().invalidateAll();
      toast.info('Assignee removed');
      return task;
    } catch (err) {
      const errMsg = message(err, 'Failed to unassign task');
      set({ updating: false, error: errMsg });
      toast.error('Failed to remove assignee', errMsg);
      return null;
    }
  },

  fetchLabels: async (projectId, boardId, force = false) => {
    const cached = get().labelsCache[projectId];
    const hasFreshCache = !force && isCacheHit(cached);
    if (hasFreshCache) {
      set({ labels: cached.data, labelsLoading: false, error: null });
    } else {
      set({ labelsLoading: true, error: null });
    }
    try {
      const authToken = token();
      const labels = await dedupeInflight(
        inflightTaskRequests,
        `labels:${projectId}:${authToken ?? 'anon'}`,
        () => tasksApi.listLabels(projectId, boardId, authToken),
      );
      set((s) => ({
        labelsCache: {
          ...s.labelsCache,
          [projectId]: { data: labels, fetchedAt: Date.now() },
        },
        ...(!s.activeBoardId || s.activeBoardId === boardId
          ? { labels, labelsLoading: false }
          : {}),
      }));
    } catch (err) {
      if (get().activeBoardId && get().activeBoardId !== boardId) return;
      set({
        labelsLoading: false,
        ...(hasFreshCache ? {} : { error: message(err, 'Failed to load labels') }),
      });
    }
  },

  createLabel: async (projectId, boardId, input) => {
    set({ creating: true, error: null });
    try {
      const label = await tasksApi.createLabel(
        projectId,
        boardId,
        input,
        token(),
      );
      set((s) => {
        const nextLabels = [...s.labels, label];
        return {
          creating: false,
          labels: nextLabels,
          labelsCache: {
            ...s.labelsCache,
            [projectId]: { data: nextLabels, fetchedAt: Date.now() },
          },
        };
      });
      return label;
    } catch (err) {
      set({ creating: false, error: message(err, 'Failed to create label') });
      return null;
    }
  },

  updateLabel: async (projectId, boardId, labelId, input) => {
    set({ updating: true, error: null });
    try {
      const updated = await tasksApi.updateLabel(
        projectId,
        boardId,
        labelId,
        input,
        token(),
      );
      set((s) => {
        const nextLabels = s.labels.map((l) => (l.id === labelId ? updated : l));
        const nextTasks = s.tasks.map((t) => ({
          ...t,
          labels: t.labels.map((l) => (l.id === labelId ? updated : l)),
        }));
        return {
          updating: false,
          labels: nextLabels,
          tasks: nextTasks,
          labelsCache: {
            ...s.labelsCache,
            [projectId]: { data: nextLabels, fetchedAt: Date.now() },
          },
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      return updated;
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to update label') });
      return null;
    }
  },

  deleteLabel: async (projectId, boardId, labelId) => {
    set({ deleting: true, error: null });
    try {
      await tasksApi.deleteLabel(projectId, boardId, labelId, token());
      set((s) => {
        const nextLabels = s.labels.filter((l) => l.id !== labelId);
        const nextTasks = s.tasks.map((t) => ({
          ...t,
          labels: t.labels.filter((l) => l.id !== labelId),
        }));
        return {
          deleting: false,
          labels: nextLabels,
          tasks: nextTasks,
          labelsCache: {
            ...s.labelsCache,
            [projectId]: { data: nextLabels, fetchedAt: Date.now() },
          },
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      return true;
    } catch (err) {
      set({ deleting: false, error: message(err, 'Failed to delete label') });
      return false;
    }
  },

  assignLabels: async (projectId, boardId, taskId, input) => {
    set({ updating: true, error: null });
    try {
      const task = await tasksApi.assignLabels(
        projectId,
        boardId,
        taskId,
        input,
        token(),
      );
      set((s) => {
        const nextTasks = s.tasks.map((t) => (t.id === taskId ? task : t));
        return {
          updating: false,
          tasks: nextTasks,
          currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      return task;
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to assign labels') });
      return null;
    }
  },

  unassignLabel: async (projectId, boardId, taskId, labelId) => {
    set({ updating: true, error: null });
    try {
      const task = await tasksApi.unassignLabel(
        projectId,
        boardId,
        taskId,
        labelId,
        token(),
      );
      set((s) => {
        const nextTasks = s.tasks.map((t) => (t.id === taskId ? task : t));
        return {
          updating: false,
          tasks: nextTasks,
          currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      return task;
    } catch (err) {
      set({
        updating: false,
        error: message(err, 'Failed to unassign label'),
      });
      return null;
    }
  },

  addDependency: async (projectId, boardId, taskId, input) => {
    set({ updating: true, error: null });
    try {
      const task = await tasksApi.addDependency(
        projectId,
        boardId,
        taskId,
        input,
        token(),
      );
      set((s) => {
        const nextTasks = s.tasks.map((t) => (t.id === taskId ? task : t));
        return {
          updating: false,
          tasks: nextTasks,
          currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      return task;
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to add dependency') });
      return null;
    }
  },

  removeDependency: async (projectId, boardId, taskId, dependsOnTaskId) => {
    set({ updating: true, error: null });
    try {
      const task = await tasksApi.removeDependency(
        projectId,
        boardId,
        taskId,
        dependsOnTaskId,
        token(),
      );
      set((s) => {
        const nextTasks = s.tasks.map((t) => (t.id === taskId ? task : t));
        return {
          updating: false,
          tasks: nextTasks,
          currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
          tasksCache: updateCachedTasks(s.tasksCache, projectId, boardId, nextTasks),
        };
      });
      return task;
    } catch (err) {
      set({
        updating: false,
        error: message(err, 'Failed to remove dependency'),
      });
      return null;
    }
  },
}));
