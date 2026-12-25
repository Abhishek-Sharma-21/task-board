import type { TaskItem } from '../types/models';

export interface QueuedTaskEdit {
  taskId: string;
  projectId: string;
  boardId: string;
  patch: {
    title?: string;
    description?: string | null;
    priority?: TaskItem['priority'];
    dueDate?: string | null;
    boardColumnId?: string;
  };
}

export function mergeQueuedTaskEdit(
  queue: QueuedTaskEdit[],
  edit: QueuedTaskEdit,
): QueuedTaskEdit[] {
  const next = [...queue];
  const existingIndex = next.findIndex((entry) => entry.taskId === edit.taskId);
  if (existingIndex >= 0) {
    next[existingIndex] = {
      ...next[existingIndex],
      ...edit,
      patch: { ...next[existingIndex].patch, ...edit.patch },
    };
  } else {
    next.push(edit);
  }
  return next;
}
