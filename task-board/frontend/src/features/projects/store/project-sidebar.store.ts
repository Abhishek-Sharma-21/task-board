import { create } from 'zustand';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi } from '../api/project.api';
import type { CreateProjectInput, Project } from '../types/project.types';

interface ProjectSidebarState {
  projects: Project[];
  loading: boolean;
  creating: boolean;
  error: string | null;
  fetchProjects: (organizationId: string) => Promise<void>;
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

export const useProjectSidebarStore = create<ProjectSidebarState>((set) => ({
  projects: [],
  loading: false,
  creating: false,
  error: null,

  clearError: () => set({ error: null }),
  reset: () => set({ projects: [], loading: false, creating: false, error: null }),

  fetchProjects: async (organizationId) => {
    set({ loading: true, error: null });
    try {
      const res = await projectApi.list(organizationId, { page: 1, limit: 100 }, token());
      set({ projects: res.data, loading: false });
    } catch (err) {
      set({ loading: false, error: message(err, 'Failed to load projects') });
    }
  },

  createProject: async (organizationId, input) => {
    set({ creating: true, error: null });
    try {
      const project = await projectApi.create(organizationId, input, token());
      set((s) => ({ creating: false, projects: [project, ...s.projects] }));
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
