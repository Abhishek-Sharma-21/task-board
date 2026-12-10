import { create } from 'zustand';
import {
  dedupeInflight,
  isCacheHit,
  useSummaryCacheStore,
  type CacheEntry,
} from '../../../lib/swr-cache';
import { toast } from '../../../store/toast.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { useBoardStore } from '../../boards/store/boards.store';
import { useProjectSidebarStore } from '../../projects/store/project-sidebar.store';
import { useProjectStore } from '../../projects/store/project.store';
import { useTaskStore } from '../../tasks/store/tasks.store';
import { organizationApi } from '../api/organization.api';
import type { OrganizationMember } from '../types/organization-member.types';
import type {
  CreateOrganizationInput,
  GetOrganizationsQuery,
  Organization,
  OrganizationDetails,
  OrganizationsListMeta,
  UpdateOrganizationInput,
} from '../types/organization.types';

interface OrganizationState {
  personalWorkspace: Organization | null;
  memberships: OrganizationMember[];
  meta: OrganizationsListMeta | null;
  currentOrganization: OrganizationDetails | null;
  selectedOrganizationId: string | null;
  loading: boolean;
  revalidating: boolean;
  creating: boolean;
  updating: boolean;
  deleting: boolean;
  error: string | null;
  workspacesFetchedAt: number | null;
  activeOrgDetailId: string | null;
  orgDetailsCache: Record<string, CacheEntry<OrganizationDetails>>;
  fetchWorkspaces: (force?: boolean) => Promise<void>;
  fetchOrganizations: (query?: GetOrganizationsQuery, force?: boolean) => Promise<void>;
  fetchOrganizationById: (id: string, force?: boolean) => Promise<OrganizationDetails | null>;
  createOrganization: (input: CreateOrganizationInput) => Promise<OrganizationMember | null>;
  updateOrganization: (id: string, input: UpdateOrganizationInput) => Promise<void>;
  deleteOrganization: (id: string) => Promise<void>;
  setSelectedOrganizationId: (id: string | null) => void;
  clearError: () => void;
  reset: () => void;
}

function token() {
  return useAuthStore.getState().accessToken;
}

function message(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

const inflightOrgRequests = new Map<string, Promise<unknown>>();

function resetWorkspaceScopedStores() {
  useProjectStore.getState().reset();
  useProjectSidebarStore.getState().reset();
  useBoardStore.getState().reset();
  useTaskStore.getState().reset();
  useSummaryCacheStore.getState().reset();
}

export const useOrganizationStore = create<OrganizationState>((set, get) => ({
  personalWorkspace: null,
  memberships: [],
  meta: null,
  currentOrganization: null,
  selectedOrganizationId: null,
  loading: false,
  revalidating: false,
  creating: false,
  updating: false,
  deleting: false,
  error: null,
  workspacesFetchedAt: null,
  activeOrgDetailId: null,
  orgDetailsCache: {},

  clearError: () => set({ error: null }),
  reset: () => {
    resetWorkspaceScopedStores();
    set({
      personalWorkspace: null,
      memberships: [],
      meta: null,
      currentOrganization: null,
      selectedOrganizationId: null,
      loading: false,
      revalidating: false,
      creating: false,
      updating: false,
      deleting: false,
      error: null,
      workspacesFetchedAt: null,
      activeOrgDetailId: null,
      orgDetailsCache: {},
    });
  },
  setSelectedOrganizationId: (id) => {
    const prevId = get().selectedOrganizationId;
    if (prevId !== id) {
      resetWorkspaceScopedStores();
    }
    set({ selectedOrganizationId: id });
  },

  fetchWorkspaces: async (force = false) => {
    const { workspacesFetchedAt, personalWorkspace, memberships } = get();
    const hasFreshCache =
      !force &&
      Boolean(personalWorkspace || memberships.length > 0) &&
      isCacheHit(
        workspacesFetchedAt ? { data: true, fetchedAt: workspacesFetchedAt } : null,
      );

    if (hasFreshCache) {
      set({ loading: false, revalidating: true, error: null });
    } else {
      set({ loading: true, revalidating: false, error: null });
    }

    try {
      const authToken = token();
      const res = await dedupeInflight(
        inflightOrgRequests,
        `workspaces:${authToken ?? 'anon'}`,
        () => organizationApi.getWorkspaces(authToken),
      );
      set((s) => {
        const nextSelected =
          s.selectedOrganizationId &&
          res.organizations.some((m: OrganizationMember) => m.organization.id === s.selectedOrganizationId)
            ? s.selectedOrganizationId
            : (res.organizations[0]?.organization.id ?? null);
        if (s.selectedOrganizationId && s.selectedOrganizationId !== nextSelected) {
          resetWorkspaceScopedStores();
        }
        return {
          personalWorkspace: res.personal,
          memberships: res.organizations,
          meta: {
            total: res.organizations.length,
            page: 1,
            limit: Math.max(1, res.organizations.length),
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
          },
          loading: false,
          revalidating: false,
          workspacesFetchedAt: Date.now(),
          selectedOrganizationId: nextSelected,
        };
      });
    } catch (err) {
      set({
        loading: false,
        revalidating: false,
        ...(hasFreshCache ? {} : { error: message(err, 'Failed to load workspaces') }),
      });
    }
  },

  fetchOrganizations: async (query, force = false) => {
    const hasCustomQuery = Boolean(query?.search?.trim() || (query?.page && query.page > 1));
    if (!hasCustomQuery) {
      await get().fetchWorkspaces(force);
      return;
    }
    set({ loading: true, error: null });
    try {
      const res = await organizationApi.list(query, token());
      set((s) => ({
        memberships: res.data,
        meta: res.meta,
        loading: false,
        selectedOrganizationId:
          s.selectedOrganizationId && res.data.some((m: OrganizationMember) => m.organization.id === s.selectedOrganizationId)
            ? s.selectedOrganizationId
            : (res.data[0]?.organization.id ?? null),
      }));
    } catch (err) {
      set({ loading: false, error: message(err, 'Failed to load organizations') });
    }
  },

  fetchOrganizationById: async (id, force = false) => {
    const cached = get().orgDetailsCache[id];
    const hasFreshCache = !force && isCacheHit(cached);
    if (hasFreshCache) {
      set({
        currentOrganization: cached.data,
        loading: false,
        revalidating: true,
        error: null,
        activeOrgDetailId: id,
      });
    } else {
      set({ loading: true, revalidating: false, error: null, activeOrgDetailId: id });
    }
    try {
      const authToken = token();
      const details = await dedupeInflight(
        inflightOrgRequests,
        `orgDetail:${id}:${authToken ?? 'anon'}`,
        () => organizationApi.getById(id, authToken),
      );
      set((s) => ({
        orgDetailsCache: {
          ...s.orgDetailsCache,
          [id]: { data: details, fetchedAt: Date.now() },
        },
        ...(s.activeOrgDetailId === id
          ? { currentOrganization: details, loading: false, revalidating: false }
          : {}),
      }));
      return details;
    } catch (err) {
      set((s) =>
        s.activeOrgDetailId === id
          ? {
              loading: false,
              revalidating: false,
              ...(hasFreshCache ? {} : { error: message(err, 'Failed to load organization') }),
            }
          : {},
      );
      return hasFreshCache ? cached.data : null;
    }
  },

  createOrganization: async (input) => {
    set({ creating: true, error: null });
    try {
      const org = await organizationApi.create(input, token());
      const res = await organizationApi.getWorkspaces(token());
      const created = res.organizations.find((m: OrganizationMember) => m.organization.id === org.id) ?? null;
      resetWorkspaceScopedStores();
      set({
        creating: false,
        personalWorkspace: res.personal,
        memberships: res.organizations,
        workspacesFetchedAt: Date.now(),
        meta: {
          total: res.organizations.length,
          page: 1,
          limit: Math.max(1, res.organizations.length),
          totalPages: 1,
          hasNextPage: false,
          hasPreviousPage: false,
        },
        selectedOrganizationId: created?.organization.id ?? org.id,
      });
      toast.success('Organization created', created?.organization.name ?? org.name);
      return created;
    } catch (err) {
      const msg = message(err, 'Failed to create organization');
      set({ creating: false, error: msg });
      toast.error('Failed to create organization', msg);
      return null;
    }
  },

  updateOrganization: async (id, input) => {
    set({ updating: true, error: null });
    try {
      const updated = await organizationApi.update(id, input, token());
      toast.success('Workspace updated', updated.name);
      useSummaryCacheStore.getState().invalidateAll();
      set((s) => {
        const cached = s.orgDetailsCache[id];
        return {
          updating: false,
          workspacesFetchedAt: Date.now(),
          personalWorkspace:
            s.personalWorkspace?.id === id ? { ...s.personalWorkspace, ...updated } : s.personalWorkspace,
          memberships: s.memberships.map((m) =>
            m.organization.id === id ? { ...m, organization: { ...m.organization, ...updated } } : m,
          ),
          currentOrganization:
            s.currentOrganization?.id === id ? { ...s.currentOrganization, ...updated } : s.currentOrganization,
          orgDetailsCache: cached
            ? {
                ...s.orgDetailsCache,
                [id]: { data: { ...cached.data, ...updated }, fetchedAt: Date.now() },
              }
            : s.orgDetailsCache,
        };
      });
    } catch (err) {
      const msg = message(err, 'Failed to update organization');
      set({ updating: false, error: msg });
      toast.error('Failed to update organization', msg);
      throw err;
    }
  },

  deleteOrganization: async (id) => {
    set({ deleting: true, error: null });
    try {
      await organizationApi.remove(id, token());
      toast.success('Organization deleted');
      if (get().selectedOrganizationId === id) {
        resetWorkspaceScopedStores();
      }
      set((s) => {
        const memberships = s.memberships.filter((m) => m.organization.id !== id);
        const nextDetailsCache = { ...s.orgDetailsCache };
        delete nextDetailsCache[id];
        return {
          deleting: false,
          memberships,
          workspacesFetchedAt: Date.now(),
          orgDetailsCache: nextDetailsCache,
          currentOrganization: s.currentOrganization?.id === id ? null : s.currentOrganization,
          selectedOrganizationId:
            s.selectedOrganizationId === id ? (memberships[0]?.organization.id ?? null) : s.selectedOrganizationId,
          meta: s.meta ? { ...s.meta, total: Math.max(0, s.meta.total - 1) } : s.meta,
        };
      });
    } catch (err) {
      const msg = message(err, 'Failed to delete organization');
      set({ deleting: false, error: msg });
      toast.error('Failed to delete organization', msg);
      throw err;
    }
  },
}));
