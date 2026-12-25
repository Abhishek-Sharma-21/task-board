import { describe, expect, it } from '@jest/globals';
import { mergeQueuedTaskEdit } from '../src/lib/offline-queue';
import { getReminderDate } from '../src/lib/task-reminder-date';

describe('offline task edits', () => {
  it('merges edits for a task without dropping earlier fields or other tasks', () => {
    const first = {
      taskId: 'task-1',
      projectId: 'project-1',
      boardId: 'board-1',
      patch: { title: 'Updated title' },
    };
    const other = {
      taskId: 'task-2',
      projectId: 'project-1',
      boardId: 'board-1',
      patch: { priority: 'High' as const },
    };

    const merged = mergeQueuedTaskEdit(
      [first, other],
      {
        ...first,
        patch: { dueDate: null },
      },
    );

    expect(merged).toHaveLength(2);
    expect(merged[0].patch).toEqual({ title: 'Updated title', dueDate: null });
    expect(merged[1]).toEqual(other);
  });
});

describe('task reminder dates', () => {
  it('schedules date-only tasks for 9 AM the day before', () => {
    const reminder = getReminderDate('2030-03-15');

    expect(reminder).not.toBeNull();
    expect(reminder?.getFullYear()).toBe(2030);
    expect(reminder?.getMonth()).toBe(2);
    expect(reminder?.getDate()).toBe(14);
    expect(reminder?.getHours()).toBe(9);
  });

  it('ignores malformed task due dates', () => {
    expect(getReminderDate('not-a-date')).toBeNull();
  });
});
