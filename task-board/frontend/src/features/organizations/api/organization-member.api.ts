import { apiClient } from '../../../lib/api-client';
import type {
  GetOrganizationMembersQuery,
  LeaveOrganizationResponse,
  OrganizationMembersListResponse,
  RemoveOrganizationMemberResponse,
  TransferOrganizationOwnershipInput,
  TransferOrganizationOwnershipResponse,
  UpdateOrganizationMemberRoleInput,
  UpdateOrganizationMemberRoleResponse,
} from '../types/organization-member.types';

function buildQuery(query?: GetOrganizationMembersQuery): string {
  if (!query) return '';
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.sortBy) params.set('sortBy', query.sortBy);
  if (query.sortOrder) params.set('sortOrder', query.sortOrder);
  if (query.role) params.set('role', query.role);
  if (query.search?.trim()) params.set('search', query.search.trim());
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function authHeaders(token: string | null | undefined): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

export const organizationMemberApi = {
  list(organizationId: string, query?: GetOrganizationMembersQuery, token?: string | null) {
    return apiClient.get<OrganizationMembersListResponse>(
      `/organizations/${organizationId}/members${buildQuery(query)}`,
      authHeaders(token),
    );
  },

  updateRole(
    organizationId: string,
    memberId: string,
    input: UpdateOrganizationMemberRoleInput,
    token?: string | null,
  ) {
    return apiClient.patch<UpdateOrganizationMemberRoleResponse>(
      `/organizations/${organizationId}/members/${memberId}`,
      input,
      authHeaders(token),
    );
  },

  remove(organizationId: string, memberId: string, token?: string | null) {
    return apiClient.delete<RemoveOrganizationMemberResponse>(
      `/organizations/${organizationId}/members/${memberId}`,
      authHeaders(token),
    );
  },

  leave(organizationId: string, token?: string | null) {
    return apiClient.delete<LeaveOrganizationResponse>(
      `/organizations/${organizationId}/leave`,
      authHeaders(token),
    );
  },

  transferOwnership(organizationId: string, input: TransferOrganizationOwnershipInput, token?: string | null) {
    return apiClient.patch<TransferOrganizationOwnershipResponse>(
      `/organizations/${organizationId}/transfer-ownership`,
      input,
      authHeaders(token),
    );
  },
};
