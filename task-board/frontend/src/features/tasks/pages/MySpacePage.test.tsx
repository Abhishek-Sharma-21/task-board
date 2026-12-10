import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { tasksApi } from '../api/tasks.api';
import { MySpacePage } from './MySpacePage';

describe('MySpacePage', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { id: 'u1', name: 'Rahul', email: 'rahul@example.com', platformRole: 'USER' },
      accessToken: 'tok-1',
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders private projects, personal tasks, assigned org tasks, and tab filters', async () => {
    vi.spyOn(tasksApi, 'mySpace').mockResolvedValue({
      personalWorkspace: {
        id: 'ws-p1',
        name: 'My Space',
        description: 'Private',
        workspaceType: 'PERSONAL',
      },
      personalProjects: [
        {
          id: 'proj-p1',
          organizationId: 'ws-p1',
          name: 'Learning TypeScript',
          description: 'Study plan',
          status: 'Active',
          priority: 'Medium',
          startDate: null,
          dueDate: null,
          archivedAt: null,
        },
      ],
      personalTasks: [
        {
          id: 'task-p1',
          projectId: 'proj-p1',
          boardId: 'b-p1',
          boardColumnId: 'c1',
          parentTaskId: null,
          title: 'Private Study Note',
          description: null,
          priority: 'High',
          startDate: null,
          dueDate: null,
          position: 0,
          estimateMinutes: null,
          completedAt: null,
          createdById: 'u1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          assignees: [],
          labels: [],
          dependencies: [],
          subtasks: [],
          organizationId: 'ws-p1',
          organizationName: 'My Space',
          workspaceType: 'PERSONAL',
          projectName: 'Learning TypeScript',
          boardName: 'Main Board',
          columnName: 'To Do',
          columnType: 'TODO',
        },
      ],
      assignedOrgTasks: [
        {
          id: 'task-o1',
          projectId: 'proj-o1',
          boardId: 'b-o1',
          boardColumnId: 'c2',
          parentTaskId: null,
          title: 'Deploy ABC API',
          description: null,
          priority: 'Urgent',
          startDate: null,
          dueDate: null,
          position: 0,
          estimateMinutes: null,
          completedAt: null,
          createdById: 'u2',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          assignees: [{ id: 'u1', name: 'Rahul', email: 'rahul@example.com' }],
          labels: [],
          dependencies: [],
          subtasks: [],
          organizationId: 'org-1',
          organizationName: 'ABC Company',
          workspaceType: 'ORGANIZATION',
          projectName: 'Website Redesign',
          boardName: 'Sprint 1',
          columnName: 'In Progress',
          columnType: 'IN_PROGRESS',
        },
      ],
      sharedWithMeCount: 2,
      stats: {
        personalProjectsCount: 1,
        totalPersonalTasks: 1,
        totalAssignedOrgTasks: 1,
        completedCount: 0,
        pendingCount: 2,
        overdueCount: 0,
        dueSoonCount: 0,
      },
    });

    render(
      <MemoryRouter>
        <MySpacePage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Space' })).toBeTruthy();
    });

    expect(screen.getAllByText('Learning TypeScript').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Private Study Note')).toBeTruthy();
    expect(screen.getByText('Deploy ABC API')).toBeTruthy();
    expect(screen.getByText(/Shared with me \(2\)/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Private (1)' }));
    expect(screen.getByText('Private Study Note')).toBeTruthy();
    expect(screen.queryByText('Deploy ABC API')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Assigned in Orgs (1)' }));
    expect(screen.queryByText('Private Study Note')).toBeNull();
    expect(screen.getByText('Deploy ABC API')).toBeTruthy();
  });
});
