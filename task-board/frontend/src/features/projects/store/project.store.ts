import { create } from 'zustand';
import type { WorkspaceType } from '../../organizations/types/organization.types';
import {
  dedupeInflight,
  invalidateRecordByPrefix,
  isCacheHit,
  useSummaryCacheStore,
  type CacheEntry,
} from '../../../lib/swr-cache';
import { toast } from '../../../store/toast.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi, projectMembersApi } from '../api/project.api';
import type {
  AddProjectMemberInput,
  CreateProjectInput,
  Project,
  ProjectMember,
  ProjectMemberPagination,
  ProjectMemberQuery,
  ProjectPagination,
  ProjectQuery,
  UpdateProjectInput,
  UpdateProjectMemberPermissionsInput,
  UpdateProjectMemberRoleInput,
} from '../types/project.types';

interface ProjectsListSnapshot {
  projects: Project[];
  pagination: ProjectPagination;
}

interface ProjectMembersSnapshot {
  members: ProjectMember[];
  pagination: ProjectMemberPagination;
}

interface ProjectState {
  projects: Project[];
  pagination: ProjectPagination | null;
  currentProject: Project | null;
  members: ProjectMember[];
  membersPagination: ProjectMemberPagination | null;
  loading: boolean;
  revalidating: boolean;
  creating: boolean;
  updating: boolean;
  deleting: boolean;
  membersLoading: boolean;
  membersRevalidating: boolean;
  membersAdding: boolean;
  membersUpdating: boolean;
  membersDeleting: boolean;
  error: string | null;
  membersError: string | null;
  query: ProjectQuery;
  membersQuery: ProjectMemberQuery;
  activeProjectsKey: string | null;
  activeProjectDetailKey: string | null;
  activeMembersKey: string | null;
  projectsCache: Record<string, CacheEntry<ProjectsListSnapshot>>;
  projectDetailCache: Record<string, CacheEntry<Project>>;
  membersCache: Record<string, CacheEntry<ProjectMembersSnapshot>>;
  fetchProjects: (organizationId: string, query?: ProjectQuery, force?: boolean, workspaceType?: WorkspaceType) => Promise<void>;
  fetchProjectById: (organizationId: string, projectId: string, force?: boolean, workspaceType?: WorkspaceType) => Promise<Project | null>;
  createProject: (organizationId: string, input: CreateProjectInput) => Promise<Project | null>;
  updateProject: (organizationId: string, projectId: string, input: UpdateProjectInput) => Promise<Project | null>;
  deleteProject: (organizationId: string, projectId: string) => Promise<boolean>;
  fetchMembers: (projectId: string, query?: ProjectMemberQuery, force?: boolean) => Promise<void>;
  addMember: (projectId: string, input: AddProjectMemberInput) => Promise<ProjectMember | null>;
  updateMemberRole: (projectId: string, userId: string, input: UpdateProjectMemberRoleInput) => Promise<ProjectMember | null>;
  updateMemberPermissions: (projectId: string, userId: string, input: UpdateProjectMemberPermissionsInput) => Promise<ProjectMember | null>;
  removeMember: (projectId: string, userId: string) => Promise<boolean>;
  setQuery: (query: Partial<ProjectQuery>) => void;
  setMembersQuery: (query: Partial<ProjectMemberQuery>) => void;
  setMembersError: (message: string | null) => void;
  clearError: () => void;
  clearMembersError: () => void;
  reset: () => void;
  resetMembers: () => void;
}

function token() {
  return useAuthStore.getState().accessToken;
}

function message(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

const defaultQuery: ProjectQuery = { page: 1, limit: 10 };
const defaultMembersQuery: ProjectMemberQuery = { page: 1, limit: 10 };
const inflightRequests = new Map<string, Promise<unknown>>();

function buildProjectsKey(organizationId: string, query: ProjectQuery): string {
  return `${organizationId}::p=${query.page ?? 1}::l=${query.limit ?? 10}::s=${query.status ?? ''}::pr=${query.priority ?? ''}::q=${(query.search ?? '').trim()}`;
}

function buildMembersKey(projectId: string, query: ProjectMemberQuery): string {
  return `${projectId}::p=${query.page ?? 1}::l=${query.limit ?? 10}::r=${query.role ?? ''}::q=${(query.search ?? '').trim()}`;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  pagination: null,
  currentProject: null,
  members: [],
  membersPagination: null,
  loading: false,
  revalidating: false,
  creating: false,
  updating: false,
  deleting: false,
  membersLoading: false,
  membersRevalidating: false,
  membersAdding: false,
  membersUpdating: false,
  membersDeleting: false,
  error: null,
  membersError: null,
  query: defaultQuery,
  membersQuery: defaultMembersQuery,
  activeProjectsKey: null,
  activeProjectDetailKey: null,
  activeMembersKey: null,
  projectsCache: {},
  projectDetailCache: {},
  membersCache: {},

  clearError: () => set({ error: null }),
  clearMembersError: () => set({ membersError: null }),
  setMembersError: (msg) => set({ membersError: msg }),
  setQuery: (query) => set((s) => ({ query: { ...s.query, ...query } })),
  setMembersQuery: (query) => set((s) => ({ membersQuery: { ...s.membersQuery, ...query } })),

  reset: () =>
    set({
      projects: [],
      pagination: null,
      currentProject: null,
      loading: false,
      revalidating: false,
      creating: false,
      updating: false,
      deleting: false,
      error: null,
      query: defaultQuery,
      activeProjectsKey: null,
      activeProjectDetailKey: null,
      projectsCache: {},
      projectDetailCache: {},
    }),

  resetMembers: () =>
    set({
      members: [],
      membersPagination: null,
      membersLoading: false,
      membersRevalidating: false,
      membersAdding: false,
      membersUpdating: false,
      membersDeleting: false,
      membersError: null,
      membersQuery: defaultMembersQuery,
      activeMembersKey: null,
      membersCache: {},
    }),

  fetchProjects: async (organizationId, query, force = false, workspaceType?: WorkspaceType) => {
    const nextQuery = { ...get().query, ...query };
    const cacheKey = buildProjectsKey(organizationId, nextQuery);
    const cached = get().projectsCache[cacheKey];
    const hasFreshCache = !force && isCacheHit(cached);

    if (hasFreshCache) {
      set({
        projects: cached.data.projects,
        pagination: cached.data.pagination,
        loading: false,
        revalidating: true,
        error: null,
        query: nextQuery,
        activeProjectsKey: cacheKey,
      });
    } else {
      set({
        loading: true,
        revalidating: false,
        error: null,
        query: nextQuery,
        activeProjectsKey: cacheKey,
      });
    }

    try {
      const authToken = token();
      const res = await dedupeInflight(
        inflightRequests,
        `projects:${cacheKey}:${authToken ?? 'anon'}`,
        () => projectApi.list(organizationId, nextQuery, authToken),
      );
      // Preserve or attach workspaceType on each project
      const projectsWithWorkspace = res.data.map((p) => ({
        ...p,
        workspaceType: workspaceType ?? p.workspaceType,
      }));
      const snapshot: ProjectsListSnapshot = {
        projects: projectsWithWorkspace,
        pagination: res.pagination,
      };
      set((s) => ({
        projectsCache: {
          ...s.projectsCache,
          [cacheKey]: { data: snapshot, fetchedAt: Date.now() },
        },
        ...(s.activeProjectsKey === cacheKey
          ? {
              projects: snapshot.projects,
              pagination: snapshot.pagination,
              loading: false,
              revalidating: false,
            }
          : {}),
      }));
    } catch (err) {
      set((s) =>
        s.activeProjectsKey === cacheKey
          ? {
              loading: false,
              revalidating: false,
              ...(hasFreshCache ? {} : { error: message(err, 'Failed to load projects') }),
            }
          : {},
      );
    }
  },

  fetchProjectById: async (organizationId, projectId, force = false, workspaceType?: WorkspaceType) => {
    const detailKey = `${organizationId}::${projectId}`;
    const cached = get().projectDetailCache[detailKey];
    const hasFreshCache = !force && isCacheHit(cached);

    if (hasFreshCache) {
      set({
        currentProject: cached.data,
        loading: false,
        revalidating: true,
        error: null,
        activeProjectDetailKey: detailKey,
      });
    } else {
      set({
        loading: true,
        revalidating: false,
        error: null,
        activeProjectDetailKey: detailKey,
      });
    }

    try {
      const authToken = token();
      const project = await dedupeInflight(
        inflightRequests,
        `projectDetail:${detailKey}:${authToken ?? 'anon'}`,
        () => projectApi.getById(organizationId, projectId, authToken),
      );
      // Preserve or attach workspaceType to the project
      const projectWithWorkspace = {
        ...project,
        workspaceType: workspaceType ?? project.workspaceType,
      };
      set((s) => ({
        projectDetailCache: {
          ...s.projectDetailCache,
          [detailKey]: { data: projectWithWorkspace, fetchedAt: Date.now() },
        },
        ...(s.activeProjectDetailKey === detailKey
          ? { currentProject: projectWithWorkspace, loading: false, revalidating: false }
          : {}),
      }));
      return projectWithWorkspace;
    } catch (err) {
      set((s) =>
        s.activeProjectDetailKey === detailKey
          ? {
              loading: false,
              revalidating: false,
              ...(hasFreshCache ? {} : { error: message(err, 'Failed to load project') }),
            }
          : {},
      );
      return hasFreshCache ? cached.data : null;
    }
  },

  createProject: async (organizationId, input) => {
    set({ creating: true, error: null });
    try {
      const project = await projectApi.create(organizationId, input, token());
      const detailKey = `${organizationId}::${project.id}`;
      set((s) => ({
        creating: false,
        projects: [project, ...s.projects],
        pagination: s.pagination
          ? { ...s.pagination, total: s.pagination.total + 1 }
          : s.pagination,
        projectsCache: invalidateRecordByPrefix(s.projectsCache, `${organizationId}::`),
        projectDetailCache: {
          ...s.projectDetailCache,
          [detailKey]: { data: project, fetchedAt: Date.now() },
        },
      }));
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Project created', project.name);
      return project;
    } catch (err) {
      const msg = message(err, 'Failed to create project');
      set({ creating: false, error: msg });
      toast.error('Failed to create project', msg);
      return null;
    }
  },

  updateProject: async (organizationId, projectId, input) => {
    set({ updating: true, error: null });
    try {
      const updated = await projectApi.update(organizationId, projectId, input, token());
      const detailKey = `${organizationId}::${projectId}`;
      set((s) => ({
        updating: false,
        projects: s.projects.map((p) => (p.id === projectId ? updated : p)),
        currentProject: s.currentProject?.id === projectId ? updated : s.currentProject,
        projectsCache: invalidateRecordByPrefix(s.projectsCache, `${organizationId}::`),
        projectDetailCache: {
          ...s.projectDetailCache,
          [detailKey]: { data: updated, fetchedAt: Date.now() },
        },
      }));
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Project updated', updated.name);
      return updated;
    } catch (err) {
      const msg = message(err, 'Failed to update project');
      set({ updating: false, error: msg });
      toast.error('Failed to update project', msg);
      return null;
    }
  },

  deleteProject: async (organizationId, projectId) => {
    set({ deleting: true, error: null });
    try {
      await projectApi.remove(organizationId, projectId, token());
      const detailKey = `${organizationId}::${projectId}`;
      set((s) => {
        const nextDetailCache = { ...s.projectDetailCache };
        delete nextDetailCache[detailKey];
        return {
          deleting: false,
          projects: s.projects.filter((p) => p.id !== projectId),
          currentProject: s.currentProject?.id === projectId ? null : s.currentProject,
          pagination: s.pagination
            ? { ...s.pagination, total: Math.max(0, s.pagination.total - 1) }
            : s.pagination,
          projectsCache: invalidateRecordByPrefix(s.projectsCache, `${organizationId}::`),
          projectDetailCache: nextDetailCache,
        };
      });
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Project deleted');
      return true;
    } catch (err) {
      const msg = message(err, 'Failed to delete project');
      set({ deleting: false, error: msg });
      toast.error('Failed to delete project', msg);
      return false;
    }
  },

  fetchMembers: async (projectId, query, force = false) => {
    const nextQuery = { ...get().membersQuery, ...query };
    const cacheKey = buildMembersKey(projectId, nextQuery);
    const cached = get().membersCache[cacheKey];
    const hasFreshCache = !force && isCacheHit(cached);

    if (hasFreshCache) {
      set({
        members: cached.data.members,
        membersPagination: cached.data.pagination,
        membersLoading: false,
        membersRevalidating: true,
        membersError: null,
        membersQuery: nextQuery,
        activeMembersKey: cacheKey,
      });
    } else {
      set({
        membersLoading: true,
        membersRevalidating: false,
        membersError: null,
        membersQuery: nextQuery,
        activeMembersKey: cacheKey,
      });
    }

    try {
      const authToken = token();
      const res = await dedupeInflight(
        inflightRequests,
        `members:${cacheKey}:${authToken ?? 'anon'}`,
        () => projectMembersApi.list(projectId, nextQuery, authToken),
      );
      const snapshot: ProjectMembersSnapshot = {
        members: res.data,
        pagination: res.pagination,
      };
      set((s) => ({
        membersCache: {
          ...s.membersCache,
          [cacheKey]: { data: snapshot, fetchedAt: Date.now() },
        },
        ...(s.activeMembersKey === cacheKey
          ? {
              members: snapshot.members,
              membersPagination: snapshot.pagination,
              membersLoading: false,
              membersRevalidating: false,
            }
          : {}),
      }));
    } catch (err) {
      set((s) =>
        s.activeMembersKey === cacheKey
          ? {
              membersLoading: false,
              membersRevalidating: false,
              ...(hasFreshCache
                ? {}
                : { membersError: message(err, 'Failed to load project members') }),
            }
          : {},
      );
    }
  },

  addMember: async (projectId, input) => {
    set({ membersAdding: true, membersError: null });
    try {
      const member = await projectMembersApi.add(projectId, input, token());
      set((s) => ({
        membersAdding: false,
        members: [member, ...s.members],
        membersPagination: s.membersPagination
          ? { ...s.membersPagination, total: s.membersPagination.total + 1 }
          : s.membersPagination,
        membersCache: invalidateRecordByPrefix(s.membersCache, `${projectId}::`),
      }));
      useSummaryCacheStore.getState().invalidatePrefix('shared-projects:');
      toast.success('Project member added');
      return member;
    } catch (err) {
      const msg = message(err, 'Failed to add project member');
      set({ membersAdding: false, membersError: msg });
      toast.error('Failed to add project member', msg);
      return null;
    }
  },

  updateMemberRole: async (projectId, userId, input) => {
    set({ membersUpdating: true, membersError: null });
    try {
      const updated = await projectMembersApi.updateRole(projectId, userId, input, token());
      set((s) => ({
        membersUpdating: false,
        members: s.members.map((m) => (m.userId === userId ? updated : m)),
        membersCache: invalidateRecordByPrefix(s.membersCache, `${projectId}::`),
      }));
      toast.success('Member role updated');
      return updated;
    } catch (err) {
      const msg = message(err, 'Failed to update member role');
      set({ membersUpdating: false, membersError: msg });
      toast.error('Failed to update member role', msg);
      return null;
    }
  },

  updateMemberPermissions: async (projectId, userId, input) => {
    set({ membersUpdating: true, membersError: null });
    try {
      const updated = await projectMembersApi.updatePermissions(
        projectId,
        userId,
        input,
        token(),
      );
      set((s) => ({
        membersUpdating: false,
        members: s.members.map((member) =>
          member.userId === userId ? updated : member,
        ),
        membersCache: invalidateRecordByPrefix(s.membersCache, `${projectId}::`),
      }));
      toast.success('Member permissions updated');
      return updated;
    } catch (err) {
      const msg = message(err, 'Failed to update member permissions');
      set({ membersUpdating: false, membersError: msg });
      toast.error('Failed to update member permissions', msg);
      return null;
    }
  },

  removeMember: async (projectId, userId) => {
    set({ membersDeleting: true, membersError: null });
    try {
      await projectMembersApi.remove(projectId, userId, token());
      toast.info('Project member removed');
      set((s) => ({
        membersDeleting: false,
        members: s.members.filter((m) => m.userId !== userId),
        membersPagination: s.membersPagination
          ? { ...s.membersPagination, total: Math.max(0, s.membersPagination.total - 1) }
          : s.membersPagination,
        membersCache: invalidateRecordByPrefix(s.membersCache, `${projectId}::`),
      }));
      useSummaryCacheStore.getState().invalidatePrefix('shared-projects:');
      return true;
    } catch (err) {
      const msg = message(err, 'Failed to remove project member');
      set({ membersDeleting: false, membersError: msg });
      toast.error('Failed to remove project member', msg);
      return false;
    }
  },
}));
