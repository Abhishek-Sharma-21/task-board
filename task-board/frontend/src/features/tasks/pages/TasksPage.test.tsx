import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { useBoardStore } from '../../boards/store/boards.store';
import { useTaskStore } from '../store/tasks.store';
import { TasksPage } from './TasksPage';

vi.mock('../../projects/api/project.api', () => ({
  projectMembersApi: {
    list: vi.fn().mockResolvedValue({ data: [], pagination: { total: 0, page: 1, limit: 100, totalPages: 0 } }),
  },
}));

vi.mock('../../organizations/api/organization-member.api', () => ({
  organizationMemberApi: {
    list: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

describe('TasksPage (My Tasks)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        platformRole: 'USER',
      },
      accessToken: 'test-token',
    });

    useBoardStore.setState({
      activeProjectId: 'proj-1',
      boards: [
        {
          id: 'board-1',
          projectId: 'proj-1',
          name: 'Product Board',
          description: null,
          isDefault: true,
          createdById: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          columns: [
            {
              id: 'col-1',
              boardId: 'board-1',
              name: 'To Do',
              type: 'TODO',
              color: '#808080',
              position: 0,
              workLimit: null,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
            {
              id: 'col-2',
              boardId: 'board-1',
              name: 'Done',
              type: 'DONE',
              color: '#10B981',
              position: 1,
              workLimit: null,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      ],
      currentBoard: null,
      loading: false,
      error: null,
      fetchBoards: vi.fn().mockResolvedValue(undefined),
    });

    useTaskStore.setState({
      tasks: [
        {
          id: 'task-1',
          projectId: 'proj-1',
          boardId: 'board-1',
          boardColumnId: 'col-1',
          parentTaskId: null,
          title: 'Write integration tests',
          description: 'Cover boards and tasks',
          priority: 'Urgent',
          startDate: null,
          dueDate: '2025-01-01',
          position: 0,
          estimateMinutes: 45,
          completedAt: null,
          createdById: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          assignees: [],
          labels: [],
          dependencies: [],
          subtasks: [],
        },
        {
          id: 'task-2',
          projectId: 'proj-1',
          boardId: 'board-1',
          boardColumnId: 'col-2',
          parentTaskId: null,
          title: 'Deploy staging',
          description: null,
          priority: 'Low',
          startDate: null,
          dueDate: null,
          position: 0,
          estimateMinutes: null,
          completedAt: '2026-01-02T00:00:00.000Z',
          createdById: 'user-2',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          assignees: [{ id: 'user-1', name: 'Alice', email: 'alice@example.com' }],
          labels: [],
          dependencies: [],
          subtasks: [],
        },
        {
          id: 'task-3',
          projectId: 'proj-1',
          boardId: 'board-1',
          boardColumnId: 'col-1',
          parentTaskId: null,
          title: 'Other user task',
          description: null,
          priority: 'Medium',
          startDate: null,
          dueDate: null,
          position: 1,
          estimateMinutes: null,
          completedAt: null,
          createdById: 'user-2',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          assignees: [{ id: 'user-2', name: 'Bob', email: 'bob@example.com' }],
          labels: [],
          dependencies: [],
          subtasks: [],
        },
      ],
      labels: [],
      loading: false,
      error: null,
      fetchTasks: vi.fn().mockResolvedValue(undefined),
      fetchLabels: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows only the current user own tasks in My Tasks and switches to Columns view', () => {
    render(
      <MemoryRouter>
        <TasksPage organizationId="org-1" projectId="proj-1" myTasksOnly />
      </MemoryRouter>,
    );

    expect(screen.getByText('Write integration tests')).toBeTruthy();
    expect(screen.getByText('Deploy staging')).toBeTruthy();
    expect(screen.queryByText('Other user task')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Columns/i }));
    expect(screen.getAllByText('To Do').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Done').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByRole('button', { name: /Add task/i }).length).toBe(2);
  });

  it('opens the task detail modal when clicking a task', () => {
    render(
      <MemoryRouter>
        <TasksPage organizationId="org-1" projectId="proj-1" myTasksOnly />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('Write integration tests'));
    expect(screen.getByRole('dialog', { name: 'Task details' })).toBeTruthy();
  });
});
