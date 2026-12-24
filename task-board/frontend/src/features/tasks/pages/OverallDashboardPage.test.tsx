import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSummaryCacheStore } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi } from '../../projects/api/project.api';
import { tasksApi } from '../api/tasks.api';
import { OverallDashboardPage } from './OverallDashboardPage';

describe('OverallDashboardPage', () => {
  beforeEach(() => {
    useSummaryCacheStore.getState().reset();
    useAuthStore.setState({
      user: { id: 'u1', name: 'Rahul', email: 'rahul@example.com', platformRole: 'USER' },
      accessToken: 'tok-1',
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('tracks both organization and personal activity with scope filtering', async () => {
    vi.spyOn(tasksApi, 'dashboard').mockResolvedValue({
      organizations: [
        {
          id: 'org-1',
          name: 'ABC Company',
          description: null,
          workspaceType: 'ORGANIZATION',
          role: 'Admin',
          joinedAt: '2026-01-01T00:00:00.000Z',
          projectCount: 1,
          boardCount: 1,
          taskCount: 1,
        },
        {
          id: 'ws-p1',
          name: 'My Space',
          description: 'Private',
          workspaceType: 'PERSONAL',
          role: 'Owner',
          joinedAt: '2026-01-01T00:00:00.000Z',
          projectCount: 1,
          boardCount: 1,
          taskCount: 1,
        },
      ],
      projects: [
        {
          id: 'proj-org',
          organizationId: 'org-1',
          organizationName: 'ABC Company',
          workspaceType: 'ORGANIZATION',
          name: 'Website Redesign',
          description: null,
          status: 'Active',
          priority: 'High',
          startDate: null,
          dueDate: null,
          archivedAt: null,
          boardCount: 1,
          taskCount: 1,
        },
        {
          id: 'proj-pers',
          organizationId: 'ws-p1',
          organizationName: 'My Space',
          workspaceType: 'PERSONAL',
          name: 'Learning Plan',
          description: null,
          status: 'Active',
          priority: 'Medium',
          startDate: null,
          dueDate: null,
          archivedAt: null,
          boardCount: 1,
          taskCount: 1,
        },
      ],
      boards: [],
      tasks: [
        {
          id: 't-org',
          projectId: 'proj-org',
          boardId: 'b-org',
          boardColumnId: 'c1',
          parentTaskId: null,
          title: 'Ship Landing Page',
          description: null,
          priority: 'Urgent',
          startDate: null,
          dueDate: null,
          position: 0,
          estimateMinutes: null,
          completedAt: null,
          createdById: 'u1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-05T00:00:00.000Z',
          assignees: [],
          labels: [],
          dependencies: [],
          subtasks: [],
          organizationId: 'org-1',
          organizationName: 'ABC Company',
          workspaceType: 'ORGANIZATION',
          projectName: 'Website Redesign',
          boardName: 'Main',
          columnName: 'Done',
          columnType: 'DONE',
        },
        {
          id: 't-pers',
          projectId: 'proj-pers',
          boardId: 'b-pers',
          boardColumnId: 'c2',
          parentTaskId: null,
          title: 'Read TypeScript Handbook',
          description: null,
          priority: 'Medium',
          startDate: null,
          dueDate: null,
          position: 0,
          estimateMinutes: null,
          completedAt: null,
          createdById: 'u1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-04T00:00:00.000Z',
          assignees: [],
          labels: [],
          dependencies: [],
          subtasks: [],
          organizationId: 'ws-p1',
          organizationName: 'My Space',
          workspaceType: 'PERSONAL',
          projectName: 'Learning Plan',
          boardName: 'Study',
          columnName: 'In Progress',
          columnType: 'IN_PROGRESS',
        },
      ],
    });

    vi.spyOn(projectApi, 'listShared').mockResolvedValue({ data: [] });

    render(
      <MemoryRouter>
        <OverallDashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Overall Dashboard' })).toBeTruthy();
    });

    expect(screen.getByRole('region', { name: 'Organization activity' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Personal activity' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'AI Assistant' }).getAttribute('href')).toBe('/ai');
    expect(screen.getByText('ABC Company')).toBeTruthy();
    expect(screen.getByText('Ship Landing Page')).toBeTruthy();
    expect(screen.getByText('Read TypeScript Handbook')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Organization (1)' }));
    expect(screen.getByText('Ship Landing Page')).toBeTruthy();
    expect(screen.queryByText('Read TypeScript Handbook')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Personal (1)' }));
    expect(screen.queryByText('Ship Landing Page')).toBeNull();
    expect(screen.getByText('Read TypeScript Handbook')).toBeTruthy();
  });

  it('paginates Organization Activity (page size 5) and All Workspace Activity (page size 10)', async () => {
    const organizations = Array.from({ length: 7 }, (_, idx) => ({
      id: `org-${idx + 1}`,
      name: `Team Org ${idx + 1}`,
      description: null,
      workspaceType: 'ORGANIZATION' as const,
      role: 'Member' as const,
      joinedAt: '2026-01-01T00:00:00.000Z',
      projectCount: 1,
      boardCount: 1,
      taskCount: 2,
    }));

    const tasks = Array.from({ length: 12 }, (_, idx) => ({
      id: `t-act-${idx + 1}`,
      projectId: 'proj-1',
      boardId: 'b-1',
      boardColumnId: 'c1',
      parentTaskId: null,
      title: `Activity Task ${idx + 1}`,
      description: null,
      priority: 'Medium' as const,
      startDate: null,
      dueDate: null,
      position: idx,
      estimateMinutes: null,
      completedAt: null,
      createdById: 'u1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: new Date(Date.UTC(2026, 0, 20 - idx)).toISOString(),
      assignees: [],
      labels: [],
      dependencies: [],
      subtasks: [],
      organizationId: 'org-1',
      organizationName: 'Team Org 1',
      workspaceType: 'ORGANIZATION' as const,
      projectName: 'Core Project',
      boardName: 'Main',
      columnName: 'To Do',
      columnType: 'TODO' as const,
    }));

    vi.spyOn(tasksApi, 'dashboard').mockResolvedValue({
      organizations,
      projects: [],
      boards: [],
      tasks,
    });
    vi.spyOn(projectApi, 'listShared').mockResolvedValue({ data: [] });

    render(
      <MemoryRouter>
        <OverallDashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('All Workspace Activity (12)')).toBeTruthy();
    });

    expect(screen.getByText('Team Org 1')).toBeTruthy();
    expect(screen.getByText('Team Org 5')).toBeTruthy();
    expect(screen.queryByText('Team Org 6')).toBeNull();

    expect(screen.getByText('Activity Task 1')).toBeTruthy();
    expect(screen.getByText('Activity Task 10')).toBeTruthy();
    expect(screen.queryByText('Activity Task 11')).toBeNull();
    expect(screen.getByText('Showing 1–10 of 12 (Page 1 of 2)')).toBeTruthy();

    const page2Buttons = screen.getAllByRole('button', { name: '2' });
    // First "2" belongs to Organization Activity compact pagination; second belongs to All Workspace Activity
    fireEvent.click(page2Buttons[0]);
    expect(screen.queryByText('Team Org 1')).toBeNull();
    expect(screen.getByText('Team Org 6')).toBeTruthy();
    expect(screen.getByText('Team Org 7')).toBeTruthy();

    fireEvent.click(page2Buttons[1]);
    expect(screen.queryByText('Activity Task 1')).toBeNull();
    expect(screen.getByText('Activity Task 11')).toBeTruthy();
    expect(screen.getByText('Activity Task 12')).toBeTruthy();
  });
});
