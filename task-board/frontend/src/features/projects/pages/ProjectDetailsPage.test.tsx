import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { useBoardStore } from '../../boards/store/boards.store';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { useTaskStore } from '../../tasks/store/tasks.store';
import { projectApi, projectMembersApi } from '../api/project.api';
import { ProjectDetailsPage } from './ProjectDetailsPage';

vi.mock('../api/project.api', () => ({
  projectApi: {
    getById: vi.fn().mockResolvedValue({
      id: 'proj-1',
      organizationId: 'org-1',
      name: 'Poultz',
      description: 'Test project',
      coverImageUrl: null,
      status: 'Active',
      priority: 'Medium',
      startDate: null,
      dueDate: null,
      createdById: 'user-1',
      archivedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }),
  },
  projectMembersApi: {
    list: vi.fn().mockResolvedValue({ data: [], pagination: { total: 0, page: 1, limit: 100, totalPages: 0 } }),
  },
}));

vi.mock('../../organizations/api/organization.api', () => ({
  organizationApi: {
    getById: vi.fn().mockResolvedValue({
      id: 'org-1',
      name: 'zonixsoft',
      description: null,
      role: 'Owner',
      createdAt: '2026-01-01T00:00:00.000Z',
    }),
  },
}));

vi.mock('../../organizations/api/organization-member.api', () => ({
  organizationMemberApi: {
    list: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

function makeBoards(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `board-${idx + 1}`,
    projectId: 'proj-1',
    name: `Board ${idx + 1}`,
    description: null,
    isDefault: idx === 0,
    createdById: 'user-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    columns: [
      {
        id: `col-${idx + 1}-1`,
        boardId: `board-${idx + 1}`,
        name: 'To Do',
        type: 'TODO' as const,
        color: '#808080',
        position: 0,
        workLimit: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  }));
}

describe('ProjectDetailsPage (many boards)', () => {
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

    const twelveBoards = makeBoards(12);
    useBoardStore.setState({
      activeProjectId: 'proj-1',
      boards: twelveBoards,
      currentBoard: twelveBoards[0],
      loading: false,
      error: null,
      fetchBoards: vi.fn().mockResolvedValue(undefined),
    });

    useTaskStore.setState({
      tasks: [],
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

  it('pins 3 board tabs and puts 12 boards in a searchable All Boards switcher', async () => {
    function LocationProbe() {
      const location = useLocation();
      return <span data-testid="location-search">{location.search}</span>;
    }

    render(
      <MemoryRouter initialEntries={['/organizations/org-1/projects/proj-1']}>
        <LocationProbe />
        <Routes>
          <Route
            path="/organizations/:organizationId/projects/:projectId"
            element={<ProjectDetailsPage />}
          />
          <Route
            path="/organizations/:organizationId/projects/:projectId/tasks"
            element={<div>Dedicated My Tasks Route</div>}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /All Boards \(12\)/i })).toBeTruthy();
    });

    expect(screen.getByRole('button', { name: /New Board/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'My Tasks' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Members' })).toBeTruthy();

    // Open All Boards switcher, search for Board 12, and select it
    fireEvent.click(screen.getByRole('button', { name: /All Boards \(12\)/i }));
    const searchInput = screen.getByPlaceholderText('Find a board...');
    fireEvent.change(searchInput, { target: { value: 'Board 12' } });

    const board12MenuItem = screen.getByRole('menuitem', { name: 'Board 12' });
    fireEvent.click(board12MenuItem);

    expect(screen.getByRole('heading', { name: 'Board 12' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Board 12' })).toBeTruthy();
    expect(screen.getByTestId('location-search').textContent).toBe('?boardId=board-12');

    // Clicking My Tasks navigates to the dedicated My Tasks route instead of replacing the Boards area
    fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
    expect(screen.getByText('Dedicated My Tasks Route')).toBeTruthy();
  });

  it('restores the board specified in ?boardId= on page reload', async () => {
    const fetchBoardsSpy = vi.fn().mockResolvedValue(undefined);
    useBoardStore.setState({ fetchBoards: fetchBoardsSpy });

    render(
      <MemoryRouter initialEntries={['/organizations/org-1/projects/proj-1?boardId=board-12']}>
        <Routes>
          <Route
            path="/organizations/:organizationId/projects/:projectId"
            element={<ProjectDetailsPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(fetchBoardsSpy).toHaveBeenCalledWith('proj-1', 'board-12');
    });
  });

  it('loads personal project route without infinite API loop and routes My Tasks / Full view under /personal/projects', async () => {
    const fetchWorkspacesSpy = vi.fn(async () => {
      useOrganizationStore.setState({
        personalWorkspace: {
          id: 'ws-p1',
          name: 'My Space',
          description: null,
          workspaceType: 'PERSONAL',
          ownerId: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        workspacesFetchedAt: Date.now(),
        loading: false,
      });
    });

    useOrganizationStore.setState({
      personalWorkspace: null,
      workspacesFetchedAt: null,
      loading: false,
      error: null,
      fetchWorkspaces: fetchWorkspacesSpy,
    });

    render(
      <MemoryRouter initialEntries={['/personal/projects/proj-1']}>
        <Routes>
          <Route path="/personal/projects/:projectId" element={<ProjectDetailsPage />} />
          <Route
            path="/personal/projects/:projectId/tasks"
            element={<div>Personal Project My Tasks</div>}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Poultz' })).toBeTruthy();
    });

    // Must not loop repeatedly after loading completes
    await waitFor(() => {
      expect(fetchWorkspacesSpy).toHaveBeenCalledTimes(1);
      expect(projectApi.getById).toHaveBeenCalledTimes(1);
    });
    expect(projectApi.getById).toHaveBeenCalledWith('ws-p1', 'proj-1', 'test-token');

    fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
    expect(screen.getByText('Personal Project My Tasks')).toBeTruthy();
  });

  it('hydrates project, boards, tasks, labels, and members in one combined getWorkspace call without redundant fetches', async () => {
    const fetchBoardsSpy = vi.fn().mockResolvedValue(undefined);
    const fetchTasksSpy = vi.fn().mockResolvedValue(undefined);
    const fetchLabelsSpy = vi.fn().mockResolvedValue(undefined);
    useBoardStore.setState({
      activeProjectId: null,
      boards: [],
      currentBoard: null,
      fetchBoards: fetchBoardsSpy,
    });
    useTaskStore.setState({
      activeBoardId: null,
      tasks: [],
      labels: [],
      fetchTasks: fetchTasksSpy,
      fetchLabels: fetchLabelsSpy,
    });

    const board1 = makeBoards(1)[0];
    const getWorkspaceMock = vi.fn().mockResolvedValue({
      project: {
        id: 'proj-1',
        organizationId: 'org-1',
        name: 'Combined Project',
        description: 'Loaded once',
        coverImageUrl: null,
        status: 'Active',
        priority: 'Medium',
        startDate: null,
        dueDate: null,
        createdById: 'user-1',
        archivedAt: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        workspaceType: 'ORGANIZATION',
      },
      organization: {
        id: 'org-1',
        name: 'zonixsoft',
        description: null,
        workspaceType: 'ORGANIZATION',
        ownerId: 'user-1',
        role: 'Owner',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      boards: [board1],
      selectedBoardId: 'board-1',
      tasks: [
        {
          id: 'task-once',
          projectId: 'proj-1',
          boardId: 'board-1',
          boardColumnId: 'col-1-1',
          parentTaskId: null,
          title: 'Bootstrapped task',
          description: null,
          priority: 'High',
          startDate: null,
          dueDate: null,
          position: 0,
          estimateMinutes: null,
          completedAt: null,
          createdById: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          assignees: [],
          labels: [],
          dependencies: [],
          subtasks: [],
        },
      ],
      labels: [],
      members: [],
    });

    (projectApi as Record<string, unknown>).getWorkspace = getWorkspaceMock;
    try {
      render(
        <MemoryRouter initialEntries={['/organizations/org-1/projects/proj-1']}>
          <Routes>
            <Route
              path="/organizations/:organizationId/projects/:projectId"
              element={<ProjectDetailsPage />}
            />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Combined Project' })).toBeTruthy();
      });

      expect(screen.getByText('Bootstrapped task')).toBeTruthy();
      expect(getWorkspaceMock).toHaveBeenCalledWith('proj-1', undefined, 'test-token');
      expect(projectApi.getById).not.toHaveBeenCalled();
      expect(fetchBoardsSpy).not.toHaveBeenCalled();
      expect(fetchTasksSpy).not.toHaveBeenCalled();
      expect(fetchLabelsSpy).not.toHaveBeenCalled();
      expect(projectMembersApi.list).not.toHaveBeenCalled();
    } finally {
      delete (projectApi as Record<string, unknown>).getWorkspace;
    }
  });
});
