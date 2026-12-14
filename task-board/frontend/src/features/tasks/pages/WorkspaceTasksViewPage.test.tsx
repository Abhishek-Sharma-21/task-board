import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { boardsApi } from '../../boards/api/boards.api';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { projectApi } from '../../projects/api/project.api';
import { tasksApi } from '../api/tasks.api';
import { WorkspaceTasksViewPage } from './WorkspaceTasksViewPage';

describe('WorkspaceTasksViewPage', () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: 'tok-1' });
    useOrganizationStore.setState({
      personalWorkspace: {
        id: 'ws-p1',
        name: 'My Space',
        description: null,
        workspaceType: 'PERSONAL',
        ownerId: 'u1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      memberships: [],
      selectedOrganizationId: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows Create personal task button only in personal scope and creates a task inside an existing personal project', async () => {
    const listMySpy = vi
      .spyOn(tasksApi, 'listMyPaged')
      .mockResolvedValueOnce({
        data: [],
        pagination: { total: 0, page: 1, limit: 10, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'task-new',
            projectId: 'proj-p1',
            boardId: 'board-p1',
            boardColumnId: 'col-todo',
            parentTaskId: null,
            title: 'Write weekly review',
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
            projectName: 'Private Goals',
            boardName: 'Main Board',
            columnName: 'To Do',
            columnType: 'TODO',
          },
        ],
        pagination: { total: 1, page: 1, limit: 10, totalPages: 1 },
      });

    vi.spyOn(projectApi, 'list').mockResolvedValue({
      data: [
        {
          id: 'proj-p1',
          organizationId: 'ws-p1',
          name: 'Private Goals',
          description: null,
          coverImageUrl: null,
          status: 'Active',
          priority: 'Medium',
          startDate: null,
          dueDate: null,
          createdById: 'u1',
          archivedAt: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
    });

    vi.spyOn(boardsApi, 'list').mockResolvedValue([
      {
        id: 'board-p1',
        projectId: 'proj-p1',
        name: 'Main Board',
        description: null,
        isDefault: true,
        createdById: 'u1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        columns: [
          {
            id: 'col-todo',
            boardId: 'board-p1',
            name: 'To Do',
            type: 'TODO',
            position: 0,
            color: '#E5E7EB',
            workLimit: null,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    ]);

    const createTaskSpy = vi.spyOn(tasksApi, 'create').mockResolvedValue({
      id: 'task-new',
      title: 'Write weekly review',
    } as never);

    render(
      <MemoryRouter>
        <WorkspaceTasksViewPage scope="personal" />
      </MemoryRouter>,
    );

    const newTaskBtn = await screen.findByRole('button', { name: /New task/i });
    expect(screen.getAllByRole('button', { name: /New task/i })).toHaveLength(1);
    fireEvent.click(newTaskBtn);

    await waitFor(() => {
      expect(screen.getByLabelText('Personal project')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Task title'), {
      target: { value: 'Write weekly review' },
    });
    fireEvent.change(screen.getByLabelText('Task priority'), {
      target: { value: 'High' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => {
      expect(createTaskSpy).toHaveBeenCalledWith(
        'proj-p1',
        'board-p1',
        expect.objectContaining({
          title: 'Write weekly review',
          boardColumnId: 'col-todo',
          priority: 'High',
        }),
        'tok-1',
      );
    });

    expect(listMySpy).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('Write weekly review')).toBeTruthy();
  });

  it('does not render Create personal task button in organization scope', async () => {
    vi.spyOn(tasksApi, 'listMyPaged').mockResolvedValue({
      data: [],
      pagination: { total: 0, page: 1, limit: 10, totalPages: 1 },
    });

    render(
      <MemoryRouter>
        <WorkspaceTasksViewPage scope="organization" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Tasks' })).toBeTruthy();
    });

    expect(screen.queryByRole('button', { name: /New task/i })).toBeNull();
  });
});
