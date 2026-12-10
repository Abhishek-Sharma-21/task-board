import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSummaryCacheStore } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { tasksApi } from '../api/tasks.api';
import { WorkspaceCalendarPage } from './WorkspaceCalendarPage';

describe('WorkspaceCalendarPage', () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: 'tok-1' });
    useOrganizationStore.getState().reset();
    useSummaryCacheStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders React Big Schedule calendar with scheduled and unscheduled tasks', async () => {
    const today = new Date().toISOString().slice(0, 10);
    vi.spyOn(tasksApi, 'listMy').mockResolvedValue([
      {
        id: 't-sched',
        projectId: 'p1',
        boardId: 'b1',
        boardColumnId: 'c1',
        parentTaskId: null,
        title: 'Sprint Demo',
        description: null,
        priority: 'High',
        startDate: today,
        dueDate: today,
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
        projectName: 'Personal Plan',
        boardName: 'Main',
        columnName: 'To Do',
        columnType: 'TODO',
      },
      {
        id: 't-unsched',
        projectId: 'p1',
        boardId: 'b1',
        boardColumnId: 'c1',
        parentTaskId: null,
        title: 'Backlog Idea',
        description: null,
        priority: 'Low',
        startDate: null,
        dueDate: null,
        position: 1,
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
        projectName: 'Personal Plan',
        boardName: 'Main',
        columnName: 'To Do',
        columnType: 'TODO',
      },
    ]);

    render(
      <MemoryRouter>
        <WorkspaceCalendarPage scope="personal" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('status', { name: 'Loading calendar' })).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Personal Calendar' })).toBeTruthy();
    });

    expect(screen.getByText('1 scheduled')).toBeTruthy();
    expect(screen.getByText('1 unscheduled')).toBeTruthy();
    expect(screen.getByText('Backlog Idea')).toBeTruthy();

    await waitFor(
      () => {
        expect(screen.getByText(/Sprint Demo · Personal Plan/)).toBeTruthy();
      },
      { timeout: 3000 },
    );
  });

  it('queries the active organization scope and renders the team calendar', async () => {
    useOrganizationStore.setState({
      memberships: [
        {
          id: 'mem-1',
          role: 'Owner',
          joinedAt: '2026-01-01T00:00:00.000Z',
          organization: {
            id: 'org-1',
            name: 'Acme Studio',
            description: null,
            workspaceType: 'ORGANIZATION',
            ownerId: 'u1',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        },
      ],
      selectedOrganizationId: 'org-1',
    });
    const listMySpy = vi.spyOn(tasksApi, 'listMy').mockResolvedValue([]);

    render(
      <MemoryRouter>
        <WorkspaceCalendarPage scope="organization" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Team Calendar' })).toBeTruthy();
    });
    expect(listMySpy).toHaveBeenCalledWith('tok-1', {
      organizationId: 'org-1',
      workspaceType: 'ORGANIZATION',
    });
    expect(screen.getByText('Acme Studio')).toBeTruthy();
    expect(screen.getByText('0 scheduled')).toBeTruthy();
    expect(screen.getByText('0 unscheduled')).toBeTruthy();
  });

  it('surfaces calendar loading failures', async () => {
    vi.spyOn(tasksApi, 'listMy').mockRejectedValue(new Error('Calendar offline'));

    render(
      <MemoryRouter>
        <WorkspaceCalendarPage scope="personal" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Calendar offline')).toBeTruthy();
    });
  });
});
