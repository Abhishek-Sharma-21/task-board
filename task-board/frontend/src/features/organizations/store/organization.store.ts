import { create } from 'zustand';
import { useAuthStore } from '../../auth/store/auth.store';
import { organizationApi } from '../api/organization.api';
import type { OrganizationMember } from '../types/organization-member.types';
import type {
  CreateOrganizationInput,
  GetOrganizationsQuery,
  OrganizationDetails,
  OrganizationsListMeta,
  UpdateOrganizationInput,
} from '../types/organization.types';

interface OrganizationState {
  memberships: OrganizationMember[];
  meta: OrganizationsListMeta | null;
  currentOrganization: OrganizationDetails | null;
  selectedOrganizationId: string | null;
  loading: boolean;
  creating: boolean;
  updating: boolean;
  deleting: boolean;
  error: string | null;
  fetchOrganizations: (query?: GetOrganizationsQuery) => Promise<void>;
  fetchOrganizationById: (id: string) => Promise<OrganizationDetails | null>;
  createOrganization: (input: CreateOrganizationInput) => Promise<OrganizationMember | null>;
  updateOrganization: (id: string, input: UpdateOrganizationInput) => Promise<void>;
  deleteOrganization: (id: string) => Promise<void>;
  setSelectedOrganizationId: (id: string | null) => void;
  clearError: () => void;
}

function token() {
  return useAuthStore.getState().accessToken;
}

function message(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

export const useOrganizationStore = create<OrganizationState>((set) => ({
  memberships: [],
  meta: null,
  currentOrganization: null,
  selectedOrganizationId: null,
  loading: false,
  creating: false,
  updating: false,
  deleting: false,
  error: null,

  clearError: () => set({ error: null }),
  setSelectedOrganizationId: (id) => set({ selectedOrganizationId: id }),

  fetchOrganizations: async (query) => {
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

  fetchOrganizationById: async (id) => {
    set({ loading: true, error: null });
    try {
      const details = await organizationApi.getById(id, token());
      set({ currentOrganization: details, loading: false });
      return details;
    } catch (err) {
      set({ loading: false, error: message(err, 'Failed to load organization') });
      return null;
    }
  },

  createOrganization: async (input) => {
    set({ creating: true, error: null });
    try {
      const org = await organizationApi.create(input, token());
      const res = await organizationApi.list({ limit: 100, sortBy: 'createdAt', sortOrder: 'DESC' }, token());
      const created = res.data.find((m: OrganizationMember) => m.organization.id === org.id) ?? null;
      set({
        creating: false,
        memberships: res.data,
        meta: res.meta,
        selectedOrganizationId: created?.organization.id ?? org.id,
      });
      return created;
    } catch (err) {
      set({ creating: false, error: message(err, 'Failed to create organization') });
      return null;
    }
  },

  updateOrganization: async (id, input) => {
    set({ updating: true, error: null });
    try {
      const updated = await organizationApi.update(id, input, token());
      set((s) => ({
        updating: false,
        memberships: s.memberships.map((m) =>
          m.organization.id === id ? { ...m, organization: { ...m.organization, ...updated } } : m,
        ),
        currentOrganization:
          s.currentOrganization?.id === id ? { ...s.currentOrganization, ...updated } : s.currentOrganization,
      }));
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to update organization') });
      throw err;
    }
  },

  deleteOrganization: async (id) => {
    set({ deleting: true, error: null });
    try {
      await organizationApi.remove(id, token());
      set((s) => {
        const memberships = s.memberships.filter((m) => m.organization.id !== id);
        return {
          deleting: false,
          memberships,
          currentOrganization: s.currentOrganization?.id === id ? null : s.currentOrganization,
          selectedOrganizationId:
            s.selectedOrganizationId === id ? (memberships[0]?.organization.id ?? null) : s.selectedOrganizationId,
          meta: s.meta ? { ...s.meta, total: Math.max(0, s.meta.total - 1) } : s.meta,
        };
      });
    } catch (err) {
      set({ deleting: false, error: message(err, 'Failed to delete organization') });
      throw err;
    }
  },
}));
