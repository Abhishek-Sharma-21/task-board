import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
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
    ]);
    vi.spyOn(tasksApi, 'listMyPaged').mockResolvedValue({
      data: [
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
      ],
      pagination: { total: 1, page: 1, limit: 10, totalPages: 1 },
    });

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
    expect(screen.getByText('Showing 1–1 of 1 (Page 1 of 1)')).toBeTruthy();
    expect(screen.getByRole('button', { name: '1' })).toBeTruthy();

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
    const listMyPagedSpy = vi.spyOn(tasksApi, 'listMyPaged').mockResolvedValue({
      data: [],
      pagination: { total: 0, page: 1, limit: 10, totalPages: 1 },
    });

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
      scheduled: 'scheduled',
    });
    expect(listMyPagedSpy).toHaveBeenCalledWith('tok-1', {
      organizationId: 'org-1',
      workspaceType: 'ORGANIZATION',
      scheduled: 'unscheduled',
      page: 1,
      limit: 10,
    });
    expect(screen.getByText('Acme Studio')).toBeTruthy();
    expect(screen.getByText('0 scheduled')).toBeTruthy();
    expect(screen.getByText('0 unscheduled')).toBeTruthy();
  });

  it('surfaces calendar loading failures', async () => {
    vi.spyOn(tasksApi, 'listMy').mockRejectedValue(new Error('Calendar offline'));
    vi.spyOn(tasksApi, 'listMyPaged').mockResolvedValue({
      data: [],
      pagination: { total: 0, page: 1, limit: 10, totalPages: 1 },
    });

    render(
      <MemoryRouter>
        <WorkspaceCalendarPage scope="personal" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Calendar offline')).toBeTruthy();
    });
  });

  it('paginates Unscheduled Tasks in calendar view with page size 10 and opens personal board routes', async () => {
    const unscheduledTasks = Array.from({ length: 12 }, (_, idx) => ({
      id: `t-un-${idx + 1}`,
      projectId: 'p1',
      boardId: 'b1',
      boardColumnId: 'c1',
      parentTaskId: null,
      title: `Unscheduled Task ${idx + 1}`,
      description: null,
      priority: 'Medium' as const,
      startDate: null,
      dueDate: null,
      position: idx,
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
      workspaceType: 'PERSONAL' as const,
      projectName: 'Personal Plan',
      boardName: 'Main',
      columnName: 'To Do',
      columnType: 'TODO' as const,
    }));

    vi.spyOn(tasksApi, 'listMy').mockResolvedValue([]);
    vi.spyOn(tasksApi, 'listMyPaged').mockImplementation(async (_token, filter) => {
      const page = filter?.page ?? 1;
      const limit = filter?.limit ?? 10;
      const slice = unscheduledTasks.slice((page - 1) * limit, page * limit);
      return {
        data: slice,
        pagination: {
          total: unscheduledTasks.length,
          page,
          limit,
          totalPages: Math.ceil(unscheduledTasks.length / limit),
        },
      };
    });

    render(
      <MemoryRouter initialEntries={['/personal/calendar']}>
        <Routes>
          <Route path="/personal/calendar" element={<WorkspaceCalendarPage scope="personal" />} />
          <Route
            path="/personal/projects/:projectId/board"
            element={<div>Personal Board Route Target</div>}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('12 unscheduled')).toBeTruthy();
    });

    expect(screen.getByText('Unscheduled Task 1')).toBeTruthy();
    expect(screen.getByText('Unscheduled Task 10')).toBeTruthy();
    expect(screen.queryByText('Unscheduled Task 11')).toBeNull();
    expect(screen.getByText('Showing 1–10 of 12 (Page 1 of 2)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '2' }));
    await waitFor(() => {
      expect(screen.getByText('Unscheduled Task 11')).toBeTruthy();
    });
    expect(screen.queryByText('Unscheduled Task 1')).toBeNull();
    expect(screen.getByText('Unscheduled Task 12')).toBeTruthy();

    fireEvent.click(screen.getByText('Unscheduled Task 11'));
    expect(screen.getByText('Personal Board Route Target')).toBeTruthy();
  });
});
