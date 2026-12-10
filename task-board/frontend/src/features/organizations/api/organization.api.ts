import { apiClient } from '../../../lib/api-client';
import type {
  AcceptInvitationResponse,
  CreateOrganizationInput,
  DeleteOrganizationResponse,
  GetOrganizationsQuery,
  MessageResponse,
  Organization,
  OrganizationDetails,
  ReceivedInvitationsResponse,
  SendOrganizationInvitationInput,
  SendOrganizationInvitationResponse,
  SentInvitationsResponse,
  UpdateOrganizationInput,
} from '../types/organization.types';
import type { OrganizationsListResponse, WorkspacesResponse } from '../types/organization-member.types';

function buildQuery(query?: GetOrganizationsQuery): string {
  if (!query) return '';
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.sortBy) params.set('sortBy', query.sortBy);
  if (query.sortOrder) params.set('sortOrder', query.sortOrder);
  if (query.search?.trim()) params.set('search', query.search.trim());
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function authHeaders(token: string | null | undefined): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

export const organizationApi = {
  getWorkspaces(token?: string | null) {
    return apiClient.get<WorkspacesResponse>('/organizations/workspaces', authHeaders(token));
  },

  getPersonal(token?: string | null) {
    return apiClient.get<Organization>('/organizations/personal', authHeaders(token));
  },

  list(query?: GetOrganizationsQuery, token?: string | null) {
    return apiClient.get<OrganizationsListResponse>(`/organizations${buildQuery(query)}`, authHeaders(token));
  },

  create(input: CreateOrganizationInput, token?: string | null) {
    return apiClient.post<Organization>('/organizations', input, authHeaders(token));
  },

  update(id: string, input: UpdateOrganizationInput, token?: string | null) {
    return apiClient.patch<Organization>(`/organizations/${id}`, input, authHeaders(token));
  },

  remove(id: string, token?: string | null) {
    return apiClient.delete<DeleteOrganizationResponse>(`/organizations/${id}`, authHeaders(token));
  },

  getById(id: string, token?: string | null) {
    return apiClient.get<OrganizationDetails>(`/organizations/${id}`, authHeaders(token));
  },

  sendInvitation(organizationId: string, input: SendOrganizationInvitationInput, token?: string | null) {
    return apiClient.post<SendOrganizationInvitationResponse>(
      `/organizations/${organizationId}/invitations`,
      input,
      authHeaders(token),
    );
  },

  getReceivedInvitations(token?: string | null) {
    return apiClient.get<ReceivedInvitationsResponse>('/organizations/invitations/received', authHeaders(token));
  },

  acceptInvitation(invitationId: string, token?: string | null) {
    return apiClient.post<AcceptInvitationResponse>(
      `/organizations/invitations/${invitationId}/accept`,
      undefined,
      authHeaders(token),
    );
  },

  rejectInvitation(invitationId: string, token?: string | null) {
    return apiClient.post<MessageResponse>(
      `/organizations/invitations/${invitationId}/reject`,
      undefined,
      authHeaders(token),
    );
  },

  getSentInvitations(organizationId: string, token?: string | null) {
    return apiClient.get<SentInvitationsResponse>(`/organizations/${organizationId}/invitations`, authHeaders(token));
  },

  cancelInvitation(organizationId: string, invitationId: string, token?: string | null) {
    return apiClient.delete<MessageResponse>(
      `/organizations/${organizationId}/invitations/${invitationId}`,
      authHeaders(token),
    );
  },
};
