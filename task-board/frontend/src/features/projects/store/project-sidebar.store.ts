import { create } from 'zustand';
import { dedupeInflight, isCacheHit, type CacheEntry } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi } from '../api/project.api';
import type { CreateProjectInput, Project } from '../types/project.types';

interface ProjectSidebarState {
  projects: Project[];
  loading: boolean;
  revalidating: boolean;
  creating: boolean;
  error: string | null;
  activeOrganizationId: string | null;
  projectsCache: Record<string, CacheEntry<Project[]>>;
  fetchProjects: (organizationId: string, force?: boolean) => Promise<void>;
  createProject: (organizationId: string, input: CreateProjectInput) => Promise<Project | null>;
  syncProject: (project: Project) => void;
  removeProject: (projectId: string) => void;
  clearError: () => void;
  reset: () => void;
}

function token() {
  return useAuthStore.getState().accessToken;
}

function message(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

const inflightSidebarProjects = new Map<string, Promise<unknown>>();

export const useProjectSidebarStore = create<ProjectSidebarState>((set, get) => ({
  projects: [],
  loading: false,
  revalidating: false,
  creating: false,
  error: null,
  activeOrganizationId: null,
  projectsCache: {},

  clearError: () => set({ error: null }),
  reset: () =>
    set({
      projects: [],
      loading: false,
      revalidating: false,
      creating: false,
      error: null,
      activeOrganizationId: null,
      projectsCache: {},
    }),

  fetchProjects: async (organizationId, force = false) => {
    const cached = get().projectsCache[organizationId];
    const hasFreshCache = !force && isCacheHit(cached);

    if (hasFreshCache) {
      set({
        projects: cached.data,
        loading: false,
        revalidating: true,
        error: null,
        activeOrganizationId: organizationId,
      });
    } else {
      set({
        loading: true,
        revalidating: false,
        error: null,
        activeOrganizationId: organizationId,
      });
    }

    try {
      const authToken = token();
      const res = await dedupeInflight(
        inflightSidebarProjects,
        `sidebar:${organizationId}:${authToken ?? 'anon'}`,
        () => projectApi.list(organizationId, { page: 1, limit: 100 }, authToken),
      );
      set((s) => ({
        projectsCache: {
          ...s.projectsCache,
          [organizationId]: { data: res.data, fetchedAt: Date.now() },
        },
        ...(s.activeOrganizationId === organizationId
          ? { projects: res.data, loading: false, revalidating: false }
          : {}),
      }));
    } catch (err) {
      set((s) =>
        s.activeOrganizationId === organizationId
          ? {
              loading: false,
              revalidating: false,
              ...(hasFreshCache ? {} : { error: message(err, 'Failed to load projects') }),
            }
          : {},
      );
    }
  },

  createProject: async (organizationId, input) => {
    set({ creating: true, error: null });
    try {
      const project = await projectApi.create(organizationId, input, token());
      set((s) => {
        const nextList = [project, ...s.projects];
        return {
          creating: false,
          projects: nextList,
          projectsCache: {
            ...s.projectsCache,
            [organizationId]: { data: nextList, fetchedAt: Date.now() },
          },
        };
      });
      return project;
    } catch (err) {
      set({ creating: false, error: message(err, 'Failed to create project') });
      return null;
    }
  },

  syncProject: (project) =>
    set((s) => ({
      projects: s.projects.map((p) => (p.id === project.id ? project : p)),
    })),

  removeProject: (projectId) =>
    set((s) => ({
      projects: s.projects.filter((p) => p.id !== projectId),
    })),
}));
