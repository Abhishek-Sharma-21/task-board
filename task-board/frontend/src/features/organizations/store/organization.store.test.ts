import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { useBoardStore } from '../../boards/store/boards.store';
import { useProjectSidebarStore } from '../../projects/store/project-sidebar.store';
import { useProjectStore } from '../../projects/store/project.store';
import { useTaskStore } from '../../tasks/store/tasks.store';
import { organizationApi } from '../api/organization.api';
import { useOrganizationStore } from './organization.store';

describe('useOrganizationStore workspace isolation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({ accessToken: 'tok-1' });
    useOrganizationStore.getState().reset();
  });

  it('clears project, sidebar, board, and task stores when switching organizations', () => {
    useOrganizationStore.setState({ selectedOrganizationId: 'org-1' });
    useProjectStore.setState({
      projects: [{ id: 'p1', organizationId: 'org-1', name: 'Org 1 Project' }] as never,
      currentProject: { id: 'p1' } as never,
    });
    useProjectSidebarStore.setState({
      projects: [{ id: 'p1', organizationId: 'org-1', name: 'Org 1 Project' }] as never,
    });
    useBoardStore.setState({ activeProjectId: 'p1', boards: [{ id: 'b1' }] as never });
    useTaskStore.setState({ activeBoardId: 'b1', tasks: [{ id: 't1' }] as never });

    useOrganizationStore.getState().setSelectedOrganizationId('org-2');

    expect(useOrganizationStore.getState().selectedOrganizationId).toBe('org-2');
    expect(useProjectStore.getState().projects).toEqual([]);
    expect(useProjectStore.getState().currentProject).toBeNull();
    expect(useProjectSidebarStore.getState().projects).toEqual([]);
    expect(useBoardStore.getState().boards).toEqual([]);
    expect(useTaskStore.getState().tasks).toEqual([]);
  });

  it('fetchWorkspaces populates personalWorkspace and organization memberships separately', async () => {
    vi.spyOn(organizationApi, 'getWorkspaces').mockResolvedValue({
      personal: {
        id: 'ws-p1',
        name: 'My Space',
        description: 'Private',
        workspaceType: 'PERSONAL',
        ownerId: 'u1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      organizations: [
        {
          id: 'mem-1',
          role: 'Owner',
          joinedAt: '2026-01-02T00:00:00.000Z',
          organization: {
            id: 'org-1',
            name: 'Acme',
            description: null,
            workspaceType: 'ORGANIZATION',
            ownerId: 'u1',
            createdAt: '2026-01-02T00:00:00.000Z',
            updatedAt: '2026-01-02T00:00:00.000Z',
          },
        },
      ],
    });

    await useOrganizationStore.getState().fetchWorkspaces();

    const state = useOrganizationStore.getState();
    expect(state.personalWorkspace?.id).toBe('ws-p1');
    expect(state.personalWorkspace?.workspaceType).toBe('PERSONAL');
    expect(state.memberships).toHaveLength(1);
    expect(state.selectedOrganizationId).toBe('org-1');
  });
});
