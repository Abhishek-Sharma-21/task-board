import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSummaryCacheStore } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi, projectMembersApi } from '../api/project.api';
import { useProjectStore } from './project.store';

function deferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const makeProject = (id: string, organizationId: string, name: string) => ({
  id,
  organizationId,
  name,
  description: null,
  coverImageUrl: null,
  status: 'Active' as const,
  priority: 'Medium' as const,
  startDate: null,
  dueDate: null,
  createdById: 'u1',
  archivedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

describe('useProjectStore Stale-While-Revalidate caching', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({ accessToken: 'tok-1' });
    useProjectStore.getState().reset();
    useProjectStore.getState().resetMembers();
    useSummaryCacheStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows cached projects immediately on revisit while revalidating in background', async () => {
    const firstProj = makeProject('p1', 'org-1', 'Initial Name');
    const refreshedProj = makeProject('p1', 'org-1', 'Updated By Teammate');

    const listSpy = vi.spyOn(projectApi, 'list').mockResolvedValueOnce({
      data: [firstProj],
      pagination: { total: 1, page: 1, limit: 12, totalPages: 1 },
    });

    await useProjectStore.getState().fetchProjects('org-1');
    expect(useProjectStore.getState().projects[0].name).toBe('Initial Name');
    expect(useProjectStore.getState().loading).toBe(false);

    const bgFetch = deferred<{
      data: typeof refreshedProj[];
      pagination: { total: 1; page: 1; limit: 12, totalPages: 1 };
    }>();
    listSpy.mockReturnValueOnce(bgFetch.promise);

    // Revisit within 5m: instant cached UI (loading=false), background revalidation active
    const revisitPromise = useProjectStore.getState().fetchProjects('org-1');
    expect(useProjectStore.getState().loading).toBe(false);
    expect(useProjectStore.getState().revalidating).toBe(true);
    expect(useProjectStore.getState().projects[0].name).toBe('Initial Name');

    bgFetch.resolve({
      data: [refreshedProj],
      pagination: { total: 1, page: 1, limit: 12, totalPages: 1 },
    });
    await revisitPromise;

    expect(useProjectStore.getState().revalidating).toBe(false);
    expect(useProjectStore.getState().projects[0].name).toBe('Updated By Teammate');
  });

  it('preserves cached projects if background revalidation fails', async () => {
    const firstProj = makeProject('p1', 'org-1', 'Cached Safe Project');
    const listSpy = vi
      .spyOn(projectApi, 'list')
      .mockResolvedValueOnce({
        data: [firstProj],
        pagination: { total: 1, page: 1, limit: 12, totalPages: 1 },
      })
      .mockRejectedValueOnce(new Error('Network timeout'));

    await useProjectStore.getState().fetchProjects('org-1');
    await useProjectStore.getState().fetchProjects('org-1');

    expect(listSpy).toHaveBeenCalledTimes(2);
    expect(useProjectStore.getState().projects[0].name).toBe('Cached Safe Project');
    expect(useProjectStore.getState().error).toBeNull();
  });

  it('isolates caches across organizations and expires after 5 minutes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    vi.spyOn(projectApi, 'list')
      .mockResolvedValueOnce({
        data: [makeProject('p-org1', 'org-1', 'Org 1 Project')],
        pagination: { total: 1, page: 1, limit: 12, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        data: [makeProject('p-pers', 'ws-pers', 'Personal Project')],
        pagination: { total: 1, page: 1, limit: 12, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        data: [makeProject('p-org1', 'org-1', 'Org 1 After 6m')],
        pagination: { total: 1, page: 1, limit: 12, totalPages: 1 },
      });

    await useProjectStore.getState().fetchProjects('org-1');
    expect(useProjectStore.getState().projects[0].name).toBe('Org 1 Project');

    await useProjectStore.getState().fetchProjects('ws-pers');
    expect(useProjectStore.getState().projects[0].name).toBe('Personal Project');

    // Expire past 5 minutes -> must show loading=true on next fetch
    vi.advanceTimersByTime(5 * 60 * 1000 + 1000);
    const expiredCall = useProjectStore.getState().fetchProjects('org-1');
    expect(useProjectStore.getState().loading).toBe(true);
    await expiredCall;
    expect(useProjectStore.getState().projects[0].name).toBe('Org 1 After 6m');
  });

  it('invalidates org project cache and summary cache when creating or updating a project', async () => {
    useSummaryCacheStore.getState().setEntry('overall-dashboard:tok-1', { ok: true });
    vi.spyOn(projectApi, 'list').mockResolvedValue({
      data: [makeProject('p1', 'org-1', 'Alpha')],
      pagination: { total: 1, page: 1, limit: 12, totalPages: 1 },
    });
    vi.spyOn(projectApi, 'create').mockResolvedValue(
      makeProject('p2', 'org-1', 'Beta'),
    );

    await useProjectStore.getState().fetchProjects('org-1');
    expect(Object.keys(useProjectStore.getState().projectsCache).length).toBe(1);

    await useProjectStore.getState().createProject('org-1', { name: 'Beta' });

    expect(useProjectStore.getState().projectsCache).toEqual({});
    expect(useSummaryCacheStore.getState().entries).toEqual({});
  });

  it('caches project members by projectId and invalidates on addMember', async () => {
    const memberRecord = {
      id: 'pm-1',
      projectId: 'p1',
      userId: 'u2',
      role: 'Member' as const,
      joinedAt: '2026-01-01T00:00:00.000Z',
      user: { id: 'u2', name: 'Bob', email: 'bob@example.com' },
    };

    const membersSpy = vi
      .spyOn(projectMembersApi, 'list')
      .mockResolvedValueOnce({
        data: [memberRecord],
        pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        data: [memberRecord],
        pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
      });

    await useProjectStore.getState().fetchMembers('p1');
    const revisit = useProjectStore.getState().fetchMembers('p1');
    expect(useProjectStore.getState().membersLoading).toBe(false);
    expect(useProjectStore.getState().membersRevalidating).toBe(true);
    await revisit;

    expect(membersSpy).toHaveBeenCalledTimes(2);
    expect(Object.keys(useProjectStore.getState().membersCache).length).toBe(1);

    vi.spyOn(projectMembersApi, 'add').mockResolvedValue({
      ...memberRecord,
      id: 'pm-2',
      userId: 'u3',
    });
    await useProjectStore.getState().addMember('p1', { email: 'carol@example.com' });
    expect(useProjectStore.getState().membersCache).toEqual({});
  });
});
