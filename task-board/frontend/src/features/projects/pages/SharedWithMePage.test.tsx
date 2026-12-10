import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi } from '../api/project.api';
import { SharedWithMePage } from './SharedWithMePage';

describe('SharedWithMePage', () => {
  beforeEach(() => {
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
  });
});
