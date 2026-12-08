import { create } from 'zustand';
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

interface TaskState {
  activeBoardId: string | null;
  tasks: Task[];
  currentTask: Task | null;
  labels: TaskLabel[];
  loading: boolean;
  labelsLoading: boolean;
  creating: boolean;
  updating: boolean;
  deleting: boolean;
  moving: boolean;
  error: string | null;
  fetchTasks: (
    projectId: string,
    boardId: string,
    boardColumnId?: string,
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
  fetchLabels: (projectId: string, boardId: string) => Promise<void>;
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

export const useTaskStore = create<TaskState>((set, get) => ({
  activeBoardId: null,
  tasks: [],
  currentTask: null,
  labels: [],
  loading: false,
  labelsLoading: false,
  creating: false,
  updating: false,
  deleting: false,
  moving: false,
  error: null,

  setError: (message) => set({ error: message }),
  clearError: () => set({ error: null }),

  reset: () =>
    set({
      activeBoardId: null,
      tasks: [],
      currentTask: null,
      labels: [],
      loading: false,
      labelsLoading: false,
      creating: false,
      updating: false,
      deleting: false,
      moving: false,
      error: null,
    }),

  fetchTasks: async (projectId, boardId) => {
    const isSameBoard = get().activeBoardId === boardId;
    set({
      activeBoardId: boardId,
      loading: true,
      error: null,
      ...(isSameBoard ? {} : { tasks: [], currentTask: null }),
    });
    try {
      const tasks = await tasksApi.list(projectId, boardId, token());
      if (get().activeBoardId !== boardId) return;
      set({ tasks, loading: false });
    } catch (err) {
      if (get().activeBoardId !== boardId) return;
      set({ loading: false, error: message(err, 'Failed to load tasks') });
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
        return {
          creating: false,
          tasks: shouldInsert && !alreadyPresent ? [task, ...baseTasks] : baseTasks,
          currentTask: task,
        };
      });
      return task;
    } catch (err) {
      set({ creating: false, error: message(err, 'Failed to create task') });
      return null;
    }
  },

  updateTask: async (projectId, boardId, taskId, input) => {
    set({ updating: true, error: null });
    try {
      const task = await tasksApi.update(
        projectId,
        boardId,
        taskId,
        input,
        token(),
      );
      set((s) => ({
        updating: false,
        tasks: s.tasks.map((t) => (t.id === taskId ? task : t)),
        currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
      }));
      return task;
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to update task') });
      return null;
    }
  },

  deleteTask: async (projectId, boardId, taskId) => {
    set({ deleting: true, error: null });
    try {
      await tasksApi.remove(projectId, boardId, taskId, token());
      set((s) => ({
        deleting: false,
        tasks: s.tasks
          .filter((t) => t.id !== taskId && t.parentTaskId !== taskId)
          .map((t) => ({
            ...t,
            subtasks: t.subtasks.filter((sub) => sub.id !== taskId),
            dependencies: t.dependencies.filter((d) => d.dependsOnTaskId !== taskId),
          })),
        currentTask: s.currentTask?.id === taskId ? null : s.currentTask,
      }));
      return true;
    } catch (err) {
      set({ deleting: false, error: message(err, 'Failed to delete task') });
      return false;
    }
  },

  moveTask: async (projectId, boardId, taskId, input) => {
    const previousTasks = get().tasks;
    set((s) => ({
      moving: true,
      error: null,
      tasks: s.tasks.map((t) =>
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
      set((s) => ({
        moving: false,
        tasks: s.tasks.map((t) => (t.id === taskId ? task : t)),
        currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
      }));
      return task;
    } catch (err) {
      set({
        moving: false,
        tasks: previousTasks,
        error: message(err, 'Failed to move task'),
      });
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
      set((s) => ({
        updating: false,
        tasks: s.tasks.map((t) => (t.id === taskId ? task : t)),
        currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
      }));
      return task;
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to assign task') });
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
      set((s) => ({
        updating: false,
        tasks: s.tasks.map((t) => (t.id === taskId ? task : t)),
        currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
      }));
      return task;
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to unassign task') });
      return null;
    }
  },

  fetchLabels: async (projectId, boardId) => {
    set({ labelsLoading: true, error: null });
    try {
      const labels = await tasksApi.listLabels(projectId, boardId, token());
      if (get().activeBoardId && get().activeBoardId !== boardId) return;
      set({ labels, labelsLoading: false });
    } catch (err) {
      if (get().activeBoardId && get().activeBoardId !== boardId) return;
      set({ labelsLoading: false, error: message(err, 'Failed to load labels') });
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
      set((s) => ({
        creating: false,
        labels: [...s.labels, label],
      }));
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
      set((s) => ({
        updating: false,
        labels: s.labels.map((l) => (l.id === labelId ? updated : l)),
        tasks: s.tasks.map((t) => ({
          ...t,
          labels: t.labels.map((l) => (l.id === labelId ? updated : l)),
        })),
      }));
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
      set((s) => ({
        deleting: false,
        labels: s.labels.filter((l) => l.id !== labelId),
        tasks: s.tasks.map((t) => ({
          ...t,
          labels: t.labels.filter((l) => l.id !== labelId),
        })),
      }));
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
      set((s) => ({
        updating: false,
        tasks: s.tasks.map((t) => (t.id === taskId ? task : t)),
        currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
      }));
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
      set((s) => ({
        updating: false,
        tasks: s.tasks.map((t) => (t.id === taskId ? task : t)),
        currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
      }));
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
      set((s) => ({
        updating: false,
        tasks: s.tasks.map((t) => (t.id === taskId ? task : t)),
        currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
      }));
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
      set((s) => ({
        updating: false,
        tasks: s.tasks.map((t) => (t.id === taskId ? task : t)),
        currentTask: s.currentTask?.id === taskId ? task : s.currentTask,
      }));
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
