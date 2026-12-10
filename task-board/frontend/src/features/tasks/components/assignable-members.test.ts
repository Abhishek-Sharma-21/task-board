import { beforeEach, describe, expect, it, vi } from 'vitest';
import { organizationMemberApi } from '../../organizations/api/organization-member.api';
import { projectMembersApi } from '../../projects/api/project.api';
import { fetchAssignableMembers } from './assignable-members';

describe('fetchAssignableMembers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns only members of the project and does not fetch organization members', async () => {
    const projectListSpy = vi.spyOn(projectMembersApi, 'list').mockResolvedValue({
      data: [
        {
          id: 'pm-1',
          projectId: 'proj-1',
          userId: 'user-1',
          role: 'Manager',
          joinedAt: '2026-01-01T00:00:00.000Z',
          user: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
        },
      ],
      pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
    });
    const orgListSpy = vi.spyOn(organizationMemberApi, 'list').mockResolvedValue({
      data: [
        {
          id: 'om-2',
          userId: 'user-2',
          name: 'Org Only Member',
          email: 'orgonly@example.com',
          role: 'Member',
          joinedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      meta: {
        total: 1,
        page: 1,
        limit: 100,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });

    const result = await fetchAssignableMembers('proj-1', 'token-1');

    expect(projectListSpy).toHaveBeenCalledWith('proj-1', { page: 1, limit: 100 }, 'token-1');
    expect(orgListSpy).not.toHaveBeenCalled();
    expect(result.map((m) => m.userId)).toEqual(['user-1']);
  });

  it('fetches additional pages of project members when totalPages > 1', async () => {
    const projectListSpy = vi
      .spyOn(projectMembersApi, 'list')
      .mockResolvedValueOnce({
        data: [
          {
            id: 'pm-1',
            projectId: 'proj-1',
            userId: 'user-1',
            role: 'Manager',
            joinedAt: '2026-01-01T00:00:00.000Z',
            user: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
          },
        ],
        pagination: { total: 2, page: 1, limit: 100, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'pm-2',
            projectId: 'proj-1',
            userId: 'user-2',
            role: 'Member',
            joinedAt: '2026-01-02T00:00:00.000Z',
            user: { id: 'user-2', name: 'Bob', email: 'bob@example.com' },
          },
        ],
        pagination: { total: 2, page: 2, limit: 100, totalPages: 2 },
      });

    const result = await fetchAssignableMembers('proj-1', 'token-1');

    expect(projectListSpy).toHaveBeenCalledTimes(2);
    expect(projectListSpy).toHaveBeenNthCalledWith(2, 'proj-1', { page: 2, limit: 100 }, 'token-1');
    expect(result.map((m) => m.userId)).toEqual(['user-1', 'user-2']);
  });
});
