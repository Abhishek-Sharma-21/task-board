import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSummaryCacheStore } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { tasksApi } from '../api/tasks.api';
import { AllTasksPage } from './AllTasksPage';

vi.mock('../api/tasks.api', () => ({
  tasksApi: {
    dashboard: vi.fn(),
  },
}));

describe('AllTasksPage (Workspace Dashboard)', () => {
  beforeEach(() => {
    useSummaryCacheStore.getState().reset();
    useAuthStore.setState({
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        platformRole: 'USER',
      },
      accessToken: 'test-token',
    });

    vi.mocked(tasksApi.dashboard).mockResolvedValue({
      organizations: [
        {
          id: 'org-1',
          name: 'Acme Studio',
          description: 'Primary org',
          role: 'Owner',
          joinedAt: '2026-01-01T00:00:00.000Z',
          projectCount: 1,
          boardCount: 2,
          taskCount: 2,
        },
        {
          id: 'org-2',
          name: 'Beta Labs',
          description: null,
          role: 'Member',
          joinedAt: '2026-02-01T00:00:00.000Z',
          projectCount: 1,
          boardCount: 1,
          taskCount: 0,
        },
      ],
      projects: [
        {
          id: 'proj-1',
          organizationId: 'org-1',
          organizationName: 'Acme Studio',
          name: 'Poultz',
          description: 'Core poultry platform',
          status: 'Active',
          priority: 'High',
          startDate: null,
          dueDate: null,
          archivedAt: null,
          boardCount: 2,
          taskCount: 2,
        },
        {
          id: 'proj-2',
          organizationId: 'org-2',
          organizationName: 'Beta Labs',
          name: 'Research Spike',
          description: null,
          status: 'Planning',
          priority: 'Low',
          startDate: null,
          dueDate: null,
          archivedAt: null,
          boardCount: 1,
          taskCount: 0,
        },
      ],
      boards: [
        {
          id: 'board-1',
          projectId: 'proj-1',
          projectName: 'Poultz',
          organizationId: 'org-1',
          organizationName: 'Acme Studio',
          name: 'Sprint Board',
          description: 'Active delivery',
          isDefault: true,
          position: 0,
          columnCount: 4,
          taskCount: 2,
          doneCount: 1,
        },
        {
          id: 'board-2',
          projectId: 'proj-2',
          projectName: 'Research Spike',
          organizationId: 'org-2',
          organizationName: 'Beta Labs',
          name: 'Discovery Board',
          description: null,
          isDefault: true,
          position: 0,
          columnCount: 4,
          taskCount: 0,
          doneCount: 0,
        },
      ],
      tasks: [
        {
          id: 'task-1',
          projectId: 'proj-1',
          boardId: 'board-1',
          boardColumnId: 'col-1',
          parentTaskId: null,
          title: 'Build workspace dashboard',
          description: null,
          priority: 'Urgent',
          startDate: null,
          dueDate: '2025-01-01',
          position: 0,
          estimateMinutes: 60,
          completedAt: null,
          createdById: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          assignees: [{ id: 'user-1', name: 'Alice', email: 'alice@example.com' }],
          labels: [{ id: 'lbl-1', name: 'Frontend', color: '#4F46E5' }],
          dependencies: [],
          subtasks: [],
          organizationId: 'org-1',
          organizationName: 'Acme Studio',
          projectName: 'Poultz',
          boardName: 'Sprint Board',
          columnName: 'In Progress',
          columnType: 'IN_PROGRESS',
        },
        {
          id: 'task-2',
          projectId: 'proj-1',
          boardId: 'board-1',
          boardColumnId: 'col-done',
          parentTaskId: null,
          title: 'Set up repo structure',
          description: null,
          priority: 'Low',
          startDate: null,
          dueDate: null,
          position: 1,
          estimateMinutes: null,
          completedAt: '2026-01-03T00:00:00.000Z',
          createdById: 'user-2',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-03T00:00:00.000Z',
          assignees: [{ id: 'user-2', name: 'Bob', email: 'bob@example.com' }],
          labels: [],
          dependencies: [],
          subtasks: [],
          organizationId: 'org-1',
          organizationName: 'Acme Studio',
          projectName: 'Poultz',
          boardName: 'Sprint Board',
          columnName: 'Done',
          columnType: 'DONE',
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders joined organizations, projects, boards, and tasks on the dashboard', async () => {
    render(
      <MemoryRouter initialEntries={['/board']}>
        <Routes>
          <Route path="/board" element={<AllTasksPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('Acme Studio').length).toBeGreaterThan(0);
    });

    expect(screen.getAllByText('Beta Labs').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Poultz').length).toBeGreaterThan(0);
    expect(screen.getByText('Research Spike')).toBeTruthy();
    expect(screen.getByText('Sprint Board')).toBeTruthy();
    expect(screen.getByText('Discovery Board')).toBeTruthy();
    expect(screen.getByText('Build workspace dashboard')).toBeTruthy();
    expect(screen.getByText('Set up repo structure')).toBeTruthy();
    expect(screen.getByText('1/2 tasks done')).toBeTruthy();
  });

  it('scopes items by organization filter and filters assigned tasks', async () => {
    render(
      <MemoryRouter initialEntries={['/board']}>
        <Routes>
          <Route path="/board" element={<AllTasksPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Research Spike')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Filter by organization'), {
      target: { value: 'org-1' },
    });

    expect(screen.queryByText('Research Spike')).toBeNull();
    expect(screen.queryByText('Discovery Board')).toBeNull();
    expect(screen.getAllByText('Poultz').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Assigned to me' }));
    expect(screen.getByText('Build workspace dashboard')).toBeTruthy();
    expect(screen.queryByText('Set up repo structure')).toBeNull();
  });

  it('navigates directly to the selected board when clicking Open board', async () => {
    render(
      <MemoryRouter initialEntries={['/board']}>
        <Routes>
          <Route path="/board" element={<AllTasksPage />} />
          <Route
            path="/organizations/:organizationId/projects/:projectId"
            element={<div>Project Board Destination</div>}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Sprint Board')).toBeTruthy();
    });

    const openBoardButtons = screen.getAllByRole('button', { name: /Open board/i });
    fireEvent.click(openBoardButtons[0]);

    expect(screen.getByText('Project Board Destination')).toBeTruthy();
  });

  it('paginates dashboard cards (page size 6) and tasks list (page size 10)', async () => {
    const projects = Array.from({ length: 8 }, (_, idx) => ({
      id: `proj-${idx + 1}`,
      organizationId: 'org-1',
      organizationName: 'Acme Studio',
      name: `Dash Project ${idx + 1}`,
      description: null,
      status: 'Active' as const,
      priority: 'Medium' as const,
      startDate: null,
      dueDate: null,
      archivedAt: null,
      boardCount: 1,
      taskCount: 1,
    }));

    const tasks = Array.from({ length: 12 }, (_, idx) => ({
      id: `task-${idx + 1}`,
      projectId: 'proj-1',
      boardId: 'board-1',
      boardColumnId: 'col-1',
      parentTaskId: null,
      title: `Dash Task ${idx + 1}`,
      description: null,
      priority: 'Medium' as const,
      startDate: null,
      dueDate: null,
      position: idx,
      estimateMinutes: null,
      completedAt: null,
      createdById: 'user-1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      assignees: [],
      labels: [],
      dependencies: [],
      subtasks: [],
      organizationId: 'org-1',
      organizationName: 'Acme Studio',
      projectName: 'Dash Project 1',
      boardName: 'Main Board',
      columnName: 'To Do',
      columnType: 'TODO' as const,
    }));

    vi.mocked(tasksApi.dashboard).mockResolvedValue({
      organizations: [
        {
          id: 'org-1',
          name: 'Acme Studio',
          description: null,
          role: 'Owner',
          joinedAt: '2026-01-01T00:00:00.000Z',
          projectCount: 8,
          boardCount: 1,
          taskCount: 12,
        },
      ],
      projects,
      boards: [],
      tasks,
    });

    render(
      <MemoryRouter initialEntries={['/board']}>
        <Routes>
          <Route path="/board" element={<AllTasksPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Dash Project 1')).toBeTruthy();
    });

    expect(screen.getByText('Dash Project 6')).toBeTruthy();
    expect(screen.queryByText('Dash Project 7')).toBeNull();
    expect(screen.getByText('Showing 1–6 of 8 (Page 1 of 2)')).toBeTruthy();

    expect(screen.getByText('Dash Task 1')).toBeTruthy();
    expect(screen.getByText('Dash Task 10')).toBeTruthy();
    expect(screen.queryByText('Dash Task 11')).toBeNull();
    expect(screen.getByText('Showing 1–10 of 12 (Page 1 of 2)')).toBeTruthy();

    const page2Buttons = screen.getAllByRole('button', { name: '2' });
    fireEvent.click(page2Buttons[0]);
    expect(screen.queryByText('Dash Project 1')).toBeNull();
    expect(screen.getByText('Dash Project 7')).toBeTruthy();
    expect(screen.getByText('Dash Project 8')).toBeTruthy();

    fireEvent.click(page2Buttons[1]);
    expect(screen.queryByText('Dash Task 1')).toBeNull();
    expect(screen.getByText('Dash Task 11')).toBeTruthy();
    expect(screen.getByText('Dash Task 12')).toBeTruthy();
  });
});
