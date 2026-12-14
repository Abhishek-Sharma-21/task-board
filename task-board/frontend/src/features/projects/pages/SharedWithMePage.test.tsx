import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSummaryCacheStore } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi } from '../api/project.api';
import { SharedWithMePage } from './SharedWithMePage';

describe('SharedWithMePage', () => {
  beforeEach(() => {
    useSummaryCacheStore.getState().reset();
    useAuthStore.setState({ accessToken: 'tok-1' });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('lists shared personal projects with owner workspace and assigned project role', async () => {
    vi.spyOn(projectApi, 'listShared').mockResolvedValue({
      data: [
        {
          id: 'proj-shared-1',
          organizationId: 'ws-abhishek',
          workspaceName: 'My Space',
          workspaceType: 'PERSONAL',
          ownerId: 'abhishek',
          name: 'Side Hustle App',
          description: 'Shared collaboration',
          status: 'Active',
          priority: 'High',
          startDate: null,
          dueDate: null,
          archivedAt: null,
          role: 'Member',
          joinedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    render(
      <MemoryRouter>
        <SharedWithMePage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Side Hustle App')).toBeTruthy();
    });
    expect(screen.getByText('Member')).toBeTruthy();
    expect(screen.getByText('My Space')).toBeTruthy();
    expect(screen.getByText('Showing 1–1 of 1 (Page 1 of 1)')).toBeTruthy();
  });

  it('paginates shared personal projects with page size 9', async () => {
    const sharedList = Array.from({ length: 11 }, (_, idx) => ({
      id: `proj-shared-${idx + 1}`,
      organizationId: 'ws-abhishek',
      workspaceName: 'My Space',
      workspaceType: 'PERSONAL' as const,
      ownerId: 'abhishek',
      name: `Shared Project ${idx + 1}`,
      description: null,
      status: 'Active' as const,
      priority: 'Medium' as const,
      startDate: null,
      dueDate: null,
      archivedAt: null,
      role: 'Member' as const,
      joinedAt: '2026-01-01T00:00:00.000Z',
    }));

    vi.spyOn(projectApi, 'listShared').mockResolvedValue({ data: sharedList });

    render(
      <MemoryRouter>
        <SharedWithMePage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Shared Project 1')).toBeTruthy();
    });

    expect(screen.getByText('Shared Project 9')).toBeTruthy();
    expect(screen.queryByText('Shared Project 10')).toBeNull();
    expect(screen.getByText('Showing 1–9 of 11 (Page 1 of 2)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(screen.queryByText('Shared Project 1')).toBeNull();
    expect(screen.getByText('Shared Project 10')).toBeTruthy();
    expect(screen.getByText('Shared Project 11')).toBeTruthy();
  });
});
