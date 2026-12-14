import { DndContext } from '@dnd-kit/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '../../tasks/types/task.types';
import type { BoardColumn } from '../types/board.types';
import { KanbanColumn } from './KanbanColumn';

function makeTask(index: number): Task {
  return {
    id: `task-${index}`,
    projectId: 'proj-1',
    boardId: 'board-1',
    boardColumnId: 'col-1',
    parentTaskId: null,
    title: `Task Item ${index}`,
    description: null,
    priority: 'Medium',
    startDate: null,
    dueDate: null,
    position: index - 1,
    estimateMinutes: null,
    completedAt: null,
    createdById: 'user-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    assignees: [],
    labels: [],
    dependencies: [],
    subtasks: [],
  };
}

describe('KanbanColumn pagination', () => {
  afterEach(() => {
    cleanup();
  });

  const column: BoardColumn = {
    id: 'col-1',
    boardId: 'board-1',
    name: 'To Do',
    type: 'TODO',
    color: '#808080',
    position: 0,
    workLimit: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('paginates column tasks page-wise with pageSize 10 (page 1 shows 1-10, page 2 shows 11-12)', () => {
    const tasks = Array.from({ length: 12 }, (_, idx) => makeTask(idx + 1));
    render(
      <DndContext>
        <KanbanColumn
          column={column}
          tasks={tasks}
          onAddTask={vi.fn()}
          onSelectTask={vi.fn()}
          onAssignTask={vi.fn()}
        />
      </DndContext>,
    );

    expect(screen.getByText('Task Item 1')).toBeTruthy();
    expect(screen.getByText('Task Item 10')).toBeTruthy();
    expect(screen.queryByText('Task Item 11')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '2' }));

    expect(screen.queryByText('Task Item 1')).toBeNull();
    expect(screen.getByText('Task Item 11')).toBeTruthy();
    expect(screen.getByText('Task Item 12')).toBeTruthy();
  });
});
