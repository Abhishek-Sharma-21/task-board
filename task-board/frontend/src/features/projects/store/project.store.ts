import { create } from 'zustand';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi, projectMembersApi } from '../api/project.api';
import type {
  CreateProjectInput,
  Project,
  ProjectPagination,
  ProjectQuery,
  UpdateProjectInput,
  AddProjectMemberInput,
  ProjectMember,
  ProjectMemberPagination,
  ProjectMemberQuery,
  UpdateProjectMemberRoleInput,
} from '../types/project.types';

interface ProjectState {
  projects: Project[];
  pagination: ProjectPagination | null;
  currentProject: Project | null;
  members: ProjectMember[];
  membersPagination: ProjectMemberPagination | null;
  loading: boolean;
  creating: boolean;
  updating: boolean;
  deleting: boolean;
  membersLoading: boolean;
  membersAdding: boolean;
  membersUpdating: boolean;
  membersDeleting: boolean;
  error: string | null;
  membersError: string | null;
  query: ProjectQuery;
  membersQuery: ProjectMemberQuery;
  fetchProjects: (organizationId: string, query?: ProjectQuery) => Promise<void>;
  fetchProjectById: (organizationId: string, projectId: string) => Promise<Project | null>;
  createProject: (organizationId: string, input: CreateProjectInput) => Promise<Project | null>;
  updateProject: (organizationId: string, projectId: string, input: UpdateProjectInput) => Promise<Project | null>;
  deleteProject: (organizationId: string, projectId: string) => Promise<boolean>;
  fetchMembers: (projectId: string, query?: ProjectMemberQuery) => Promise<void>;
  addMember: (projectId: string, input: AddProjectMemberInput) => Promise<ProjectMember | null>;
  updateMemberRole: (projectId: string, userId: string, input: UpdateProjectMemberRoleInput) => Promise<ProjectMember | null>;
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

const defaultQuery: ProjectQuery = { page: 1, limit: 12 };
const defaultMembersQuery: ProjectMemberQuery = { page: 1, limit: 20 };

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  pagination: null,
  currentProject: null,
  members: [],
  membersPagination: null,
  loading: false,
  creating: false,
  updating: false,
  deleting: false,
  membersLoading: false,
  membersAdding: false,
  membersUpdating: false,
  membersDeleting: false,
  error: null,
  membersError: null,
  query: defaultQuery,
  membersQuery: defaultMembersQuery,

  clearError: () => set({ error: null }),
  clearMembersError: () => set({ membersError: null }),
  setMembersError: (message) => set({ membersError: message }),
  setQuery: (query) => set((s) => ({ query: { ...s.query, ...query } })),
  setMembersQuery: (query) => set((s) => ({ membersQuery: { ...s.membersQuery, ...query } })),
  reset: () =>
    set({
      projects: [],
      pagination: null,
      currentProject: null,
      loading: false,
      creating: false,
      updating: false,
      deleting: false,
      error: null,
      query: defaultQuery,
    }),
  resetMembers: () =>
    set({
      members: [],
      membersPagination: null,
      membersLoading: false,
      membersAdding: false,
      membersUpdating: false,
      membersDeleting: false,
      membersError: null,
      membersQuery: defaultMembersQuery,
    }),

  fetchProjects: async (organizationId, query) => {
    const nextQuery = { ...get().query, ...query };
    set({ loading: true, error: null, query: nextQuery });
    try {
      const res = await projectApi.list(organizationId, nextQuery, token());
      set({ projects: res.data, pagination: res.pagination, loading: false });
    } catch (err) {
      set({ loading: false, error: message(err, 'Failed to load projects') });
    }
  },

  fetchProjectById: async (organizationId, projectId) => {
    set({ loading: true, error: null });
    try {
      const project = await projectApi.getById(organizationId, projectId, token());
      set({ currentProject: project, loading: false });
      return project;
    } catch (err) {
      set({ loading: false, error: message(err, 'Failed to load project') });
      return null;
    }
  },

  createProject: async (organizationId, input) => {
    set({ creating: true, error: null });
    try {
      const project = await projectApi.create(organizationId, input, token());
      set((s) => ({
        creating: false,
        projects: [project, ...s.projects],
        pagination: s.pagination
          ? { ...s.pagination, total: s.pagination.total + 1 }
          : s.pagination,
      }));
      return project;
    } catch (err) {
      set({ creating: false, error: message(err, 'Failed to create project') });
      return null;
    }
  },

  updateProject: async (organizationId, projectId, input) => {
    set({ updating: true, error: null });
    try {
      const updated = await projectApi.update(organizationId, projectId, input, token());
      set((s) => ({
        updating: false,
        projects: s.projects.map((p) => (p.id === projectId ? updated : p)),
        currentProject: s.currentProject?.id === projectId ? updated : s.currentProject,
      }));
      return updated;
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to update project') });
      return null;
    }
  },

  deleteProject: async (organizationId, projectId) => {
    set({ deleting: true, error: null });
    try {
      await projectApi.remove(organizationId, projectId, token());
      set((s) => ({
        deleting: false,
        projects: s.projects.filter((p) => p.id !== projectId),
        currentProject: s.currentProject?.id === projectId ? null : s.currentProject,
        pagination: s.pagination
          ? { ...s.pagination, total: Math.max(0, s.pagination.total - 1) }
          : s.pagination,
      }));
      return true;
    } catch (err) {
      set({ deleting: false, error: message(err, 'Failed to delete project') });
      return false;
    }
  },

  fetchMembers: async (projectId, query) => {
    const nextQuery = { ...get().membersQuery, ...query };
    set({ membersLoading: true, membersError: null, membersQuery: nextQuery });
    try {
      const res = await projectMembersApi.list(projectId, nextQuery, token());
      set({ members: res.data, membersPagination: res.pagination, membersLoading: false });
    } catch (err) {
      set({ membersLoading: false, membersError: message(err, 'Failed to load project members') });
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
      }));
      return member;
    } catch (err) {
      set({ membersAdding: false, membersError: message(err, 'Failed to add project member') });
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
      }));
      return updated;
    } catch (err) {
      set({ membersUpdating: false, membersError: message(err, 'Failed to update member role') });
      return null;
    }
  },

  removeMember: async (projectId, userId) => {
    set({ membersDeleting: true, membersError: null });
    try {
      await projectMembersApi.remove(projectId, userId, token());
      set((s) => ({
        membersDeleting: false,
        members: s.members.filter((m) => m.userId !== userId),
        membersPagination: s.membersPagination
          ? { ...s.membersPagination, total: Math.max(0, s.membersPagination.total - 1) }
          : s.membersPagination,
      }));
      return true;
    } catch (err) {
      set({ membersDeleting: false, membersError: message(err, 'Failed to remove project member') });
      return false;
    }
  },
}));
