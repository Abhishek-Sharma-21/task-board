import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToastStore } from '../../../store/toast.store';
import { tasksApi } from '../api/tasks.api';
import type { Task } from '../types/task.types';
import { useTaskStore } from './tasks.store';

function makeTask(overrides: Partial<Task> & { id: string; title: string; boardColumnId: string; position: number }): Task {
  return {
    projectId: 'proj-1',
    boardId: 'board-1',
    parentTaskId: null,
    description: null,
    priority: 'Medium',
    startDate: null,
    dueDate: null,
    estimateMinutes: null,
    completedAt: null,
    createdById: 'user-1',
    assignees: [],
    labels: [],
    subtasks: [],
    dependencies: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('tasks.store optimistic updates & toasts', () => {
  beforeEach(() => {
    useToastStore.getState().clearToasts();
    useTaskStore.getState().reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useToastStore.getState().clearToasts();
  });

  it('reindexes source and target columns optimistically on moveTask and fires toast on column change', async () => {
    const t1 = makeTask({ id: 't1', title: 'First Todo', boardColumnId: 'col-todo', position: 0 });
    const t2 = makeTask({ id: 't2', title: 'Second Todo', boardColumnId: 'col-todo', position: 1 });
    const t3 = makeTask({ id: 't3', title: 'In Progress Item', boardColumnId: 'col-ip', position: 0 });

    useTaskStore.setState({ activeBoardId: 'board-1', tasks: [t1, t2, t3] });

    let resolveApi!: (task: Task) => void;
    const movePromise = new Promise<Task>((resolve) => {
      resolveApi = resolve;
    });
    vi.spyOn(tasksApi, 'move').mockReturnValue(movePromise);

    const action = useTaskStore
      .getState()
      .moveTask('proj-1', 'board-1', 't1', { boardColumnId: 'col-ip', position: 0 });

    // Immediate optimistic state before API resolves
    const mid = useTaskStore.getState().tasks;
    expect(mid.find((t) => t.id === 't1')?.boardColumnId).toBe('col-ip');
    expect(mid.find((t) => t.id === 't1')?.position).toBe(0);
    expect(mid.find((t) => t.id === 't3')?.position).toBe(1);
    expect(mid.find((t) => t.id === 't2')?.position).toBe(0);

    resolveApi({ ...t1, boardColumnId: 'col-ip', position: 0 });
    await action;

    const toasts = useToastStore.getState().toasts;
    expect(toasts.some((t) => t.variant === 'success' && t.title === 'Task moved')).toBe(true);
  });

  it('rolls back tasks and emits an error toast if moveTask fails', async () => {
    const t1 = makeTask({ id: 't1', title: 'Blocked Task', boardColumnId: 'col-todo', position: 0 });
    useTaskStore.setState({ activeBoardId: 'board-1', tasks: [t1] });

    vi.spyOn(tasksApi, 'move').mockRejectedValue(new Error('Forbidden: viewer cannot move tasks'));

    const result = await useTaskStore
      .getState()
      .moveTask('proj-1', 'board-1', 't1', { boardColumnId: 'col-ip', position: 0 });

    expect(result).toBeNull();
    expect(useTaskStore.getState().tasks[0].boardColumnId).toBe('col-todo');
    expect(useTaskStore.getState().error).toBe('Forbidden: viewer cannot move tasks');

    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0].variant).toBe('error');
    expect(toasts[0].title).toBe('Could not move task');
    expect(toasts[0].description).toBe('Forbidden: viewer cannot move tasks');
  });

  it('optimistically updates task title and rolls back with error toast on updateTask failure', async () => {
    const t1 = makeTask({ id: 't1', title: 'Original Title', boardColumnId: 'col-todo', position: 0 });
    useTaskStore.setState({ activeBoardId: 'board-1', tasks: [t1], currentTask: t1 });

    let rejectApi!: (err: Error) => void;
    const updatePromise = new Promise<Task>((_, reject) => {
      rejectApi = reject;
    });
    vi.spyOn(tasksApi, 'update').mockReturnValue(updatePromise);

    const action = useTaskStore
      .getState()
      .updateTask('proj-1', 'board-1', 't1', { title: 'Optimistic Title' });

    expect(useTaskStore.getState().tasks[0].title).toBe('Optimistic Title');
    expect(useTaskStore.getState().currentTask?.title).toBe('Optimistic Title');

    rejectApi(new Error('Validation error'));
    const res = await action;

    expect(res).toBeNull();
    expect(useTaskStore.getState().tasks[0].title).toBe('Original Title');
    expect(useTaskStore.getState().currentTask?.title).toBe('Original Title');
    expect(useToastStore.getState().toasts[0].variant).toBe('error');
  });
});
