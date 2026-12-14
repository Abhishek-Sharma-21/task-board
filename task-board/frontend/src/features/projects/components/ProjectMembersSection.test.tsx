import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { organizationMemberApi } from '../../organizations/api/organization-member.api';
import { useProjectStore } from '../store/project.store';
import { ProjectMembersSection } from './ProjectMembersSection';

describe('ProjectMembersSection', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        platformRole: 'USER',
      },
      accessToken: 'token-1',
    });

    useProjectStore.setState({
      members: [
        {
          id: 'pm-1',
          projectId: 'proj-1',
          userId: 'user-1',
          role: 'Manager',
          joinedAt: '2026-01-01T00:00:00.000Z',
          user: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
        },
      ],
      membersPagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
      membersLoading: false,
      membersAdding: false,
      membersUpdating: false,
      membersDeleting: false,
      membersError: null,
      fetchMembers: vi.fn().mockResolvedValue(undefined),
      addMember: vi.fn().mockResolvedValue(null),
      updateMemberRole: vi.fn().mockResolvedValue(null),
      removeMember: vi.fn().mockResolvedValue(false),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('loads all organization member pages into the add-member dropdown and excludes existing project members', async () => {
    const listSpy = vi
      .spyOn(organizationMemberApi, 'list')
      .mockResolvedValueOnce({
        data: [
          {
            id: 'om-1',
            userId: 'user-1',
            name: 'Alice',
            email: 'alice@example.com',
            role: 'Owner',
            joinedAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'om-2',
            userId: 'user-2',
            name: 'Bob',
            email: 'bob@example.com',
            role: 'Member',
            joinedAt: '2026-01-02T00:00:00.000Z',
          },
        ],
        meta: {
          total: 3,
          page: 1,
          limit: 100,
          totalPages: 2,
          hasNextPage: true,
          hasPreviousPage: false,
        },
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'om-3',
            userId: 'user-3',
            name: 'Carol',
            email: 'carol@example.com',
            role: 'Admin',
            joinedAt: '2026-01-03T00:00:00.000Z',
          },
        ],
        meta: {
          total: 3,
          page: 2,
          limit: 100,
          totalPages: 2,
          hasNextPage: false,
          hasPreviousPage: true,
        },
      });

    render(
      <ProjectMembersSection
        projectId="proj-1"
        organizationId="org-1"
        workspaceType="ORGANIZATION"
        organizationRole="Owner"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '+ Add member' }));

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Bob (bob@example.com)' })).toBeTruthy();
    });

    expect(listSpy).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('option', { name: 'Carol (carol@example.com)' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Alice (alice@example.com)' })).toBeNull();
  });
});
