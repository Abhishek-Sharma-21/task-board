import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tasksApi } from '../../tasks/api/tasks.api';
import { useBoardStore } from '../store/boards.store';
import { useTaskStore } from '../../tasks/store/tasks.store';
import { BoardPage } from './BoardPage';

vi.mock('../../projects/api/project.api', () => ({
  projectMembersApi: {
    list: vi.fn().mockResolvedValue({
      data: [
        {
          id: 'pm-1',
          projectId: 'proj-1',
          userId: 'user-1',
          role: 'Manager',
          joinedAt: '2026-01-01T00:00:00.000Z',
          user: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
        },
        {
          id: 'pm-2',
          projectId: 'proj-1',
          userId: 'user-2',
          role: 'Member',
          joinedAt: '2026-01-01T00:00:00.000Z',
          user: { id: 'user-2', name: 'Bob', email: 'bob@example.com' },
        },
      ],
      pagination: { total: 2, page: 1, limit: 100, totalPages: 1 },
    }),
  },
}));

vi.mock('../../organizations/api/organization-member.api', () => ({
  organizationMemberApi: {
    list: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

describe('BoardPage', () => {
  const realFetchTasks = useTaskStore.getState().fetchTasks;

  beforeEach(() => {
    useBoardStore.setState({
      activeProjectId: 'proj-1',
      boards: [
        {
          id: 'board-1',
          projectId: 'proj-1',
          name: 'Sprint 1',
          description: 'Active sprint board',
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
              name: 'In Progress',
              type: 'IN_PROGRESS',
              color: '#3B82F6',
              position: 1,
              workLimit: null,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
            {
              id: 'col-3',
              boardId: 'board-1',
              name: 'Review',
              type: 'REVIEW',
              color: '#F59E0B',
              position: 2,
              workLimit: null,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
            {
              id: 'col-4',
              boardId: 'board-1',
              name: 'Done',
              type: 'DONE',
              color: '#10B981',
              position: 3,
              workLimit: 1,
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
          title: 'Setup authentication',
          description: 'JWT + refresh cookie',
          priority: 'High',
          startDate: null,
          dueDate: null,
          position: 0,
          estimateMinutes: 90,
          completedAt: null,
          createdById: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          assignees: [{ id: 'user-1', name: 'Alice', email: 'alice@example.com' }],
          labels: [{ id: 'lbl-1', name: 'Backend', color: '#4F46E5' }],
          dependencies: [],
          subtasks: [],
        },
      ],
      labels: [{ id: 'lbl-1', name: 'Backend', color: '#4F46E5' }],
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

  it('renders the 4 static workflow columns without column modification controls', () => {
    render(
      <MemoryRouter>
        <BoardPage organizationId="org-1" projectId="proj-1" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Sprint 1')).toBeTruthy();
    expect(screen.getAllByText('To Do').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('In Progress').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Review').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Done').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Setup authentication')).toBeTruthy();
    expect(screen.getByText('1h 30m')).toBeTruthy();

    expect(screen.queryByRole('button', { name: /Add Column/i })).toBeNull();
    expect(screen.queryByLabelText(/Edit column/i)).toBeNull();
    expect(screen.queryByLabelText(/Delete column/i)).toBeNull();
  });

  it('filters tasks by search query without hiding columns', () => {
    render(
      <MemoryRouter>
        <BoardPage organizationId="org-1" projectId="proj-1" />
      </MemoryRouter>,
    );

    const searchInput = screen.getByPlaceholderText('Search tasks on board...');
    fireEvent.change(searchInput, { target: { value: 'nonexistent' } });

    expect(screen.queryByText('Setup authentication')).toBeNull();
    expect(screen.getAllByText('To Do').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Review').length).toBeGreaterThanOrEqual(1);
  });

  it('opens the quick assign modal from a task card', async () => {
    render(
      <MemoryRouter>
        <BoardPage organizationId="org-1" projectId="proj-1" />
      </MemoryRouter>,
    );

    const assignBtn = screen.getByLabelText('Assign people to Setup authentication');
    fireEvent.click(assignBtn);

    expect(
      screen.getByRole('dialog', { name: 'Assign "Setup authentication"' }),
    ).toBeTruthy();
    expect(await screen.findByText('Bob')).toBeTruthy();
  });

  it('passes ?boardId= to fetchBoards when opening a board URL', async () => {
    const fetchBoardsSpy = vi.fn().mockResolvedValue(undefined);
    useBoardStore.setState({ fetchBoards: fetchBoardsSpy });

    render(
      <MemoryRouter initialEntries={['/organizations/org-1/projects/proj-1/board?boardId=board-2']}>
        <Routes>
          <Route
            path="/organizations/:organizationId/projects/:projectId/board"
            element={<BoardPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(fetchBoardsSpy).toHaveBeenCalledWith('proj-1', 'board-2');
    });
  });

  it('ignores stale fetchTasks responses from previous boards in useTaskStore', async () => {
    let resolveBoard1!: (value: any[]) => void;
    const board1Promise = new Promise<any[]>((resolve) => {
      resolveBoard1 = resolve;
    });
    const board2Task = {
      ...useTaskStore.getState().tasks[0],
      id: 'task-b2',
      boardId: 'board-2',
      title: 'Board 2 persisted task',
    };
    const listSpy = vi
      .spyOn(tasksApi, 'list')
      .mockImplementationOnce(() => board1Promise)
      .mockResolvedValueOnce([board2Task]);

    useTaskStore.setState({ activeBoardId: null, tasks: [], fetchTasks: realFetchTasks });
    const req1 = useTaskStore.getState().fetchTasks('proj-1', 'board-1');
    const req2 = useTaskStore.getState().fetchTasks('proj-1', 'board-2');
    await req2;
    resolveBoard1([]);
    await req1;

    expect(useTaskStore.getState().tasks.map((t) => t.id)).toEqual(['task-b2']);
    listSpy.mockRestore();
  });
});
