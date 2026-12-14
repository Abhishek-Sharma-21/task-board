import { apiClient } from '../../../lib/api-client';
import type {
  CreateProjectInput,
  DeleteProjectResponse,
  Project,
  ProjectQuery,
  ProjectsListResponse,
  SharedProjectsResponse,
  UpdateProjectInput,
  AddProjectMemberInput,
  DeleteProjectMemberResponse,
  ProjectMember,
  ProjectMemberQuery,
  ProjectMembersListResponse,
  PersonalCollaboratorsResponse,
  ProjectBoardWorkspaceResponse,
  UpdateProjectMemberRoleInput,
} from '../types/project.types';

function buildQuery(query?: ProjectQuery): string {
  if (!query) return '';
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.status) params.set('status', query.status);
  if (query.priority) params.set('priority', query.priority);
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function buildMemberQuery(query?: ProjectMemberQuery): string {
  if (!query) return '';
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.role) params.set('role', query.role);
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function authHeaders(token: string | null | undefined): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

export const projectApi = {
  listShared(token?: string | null, query?: { page?: number; limit?: number }) {
    const params = new URLSearchParams();
    if (query?.page !== undefined) params.set('page', String(query.page));
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    const qs = params.toString();
    return apiClient.get<SharedProjectsResponse>(
      `/projects/shared${qs ? `?${qs}` : ''}`,
      authHeaders(token),
    );
  },

  listPersonalCollaborators(token?: string | null, search?: string) {
    const params = new URLSearchParams();
    if (search?.trim()) params.set('search', search.trim());
    const qs = params.toString();
    return apiClient.get<PersonalCollaboratorsResponse>(
      `/projects/personal-collaborators${qs ? `?${qs}` : ''}`,
      authHeaders(token),
    );
  },

  list(organizationId: string, query?: ProjectQuery, token?: string | null) {
    return apiClient.get<ProjectsListResponse>(
      `/organizations/${organizationId}/projects${buildQuery(query)}`,
      authHeaders(token),
    );
  },

  getById(organizationId: string, projectId: string, token?: string | null) {
    return apiClient.get<Project>(
      `/organizations/${organizationId}/projects/${projectId}`,
      authHeaders(token),
    );
  },

  getWorkspace(projectId: string, boardId?: string, token?: string | null) {
    const qs = boardId ? `?boardId=${encodeURIComponent(boardId)}` : '';
    return apiClient.get<ProjectBoardWorkspaceResponse>(
      `/projects/${projectId}/workspace${qs}`,
      authHeaders(token),
    );
  },

  create(organizationId: string, input: CreateProjectInput, token?: string | null) {
    return apiClient.post<Project>(
      `/organizations/${organizationId}/projects`,
      input,
      authHeaders(token),
    );
  },

  update(organizationId: string, projectId: string, input: UpdateProjectInput, token?: string | null) {
    return apiClient.patch<Project>(
      `/organizations/${organizationId}/projects/${projectId}`,
      input,
      authHeaders(token),
    );
  },

  remove(organizationId: string, projectId: string, token?: string | null) {
    return apiClient.delete<DeleteProjectResponse>(
      `/organizations/${organizationId}/projects/${projectId}`,
      authHeaders(token),
    );
  },
};

export const projectMembersApi = {
  list(projectId: string, query?: ProjectMemberQuery, token?: string | null) {
    return apiClient.get<ProjectMembersListResponse>(
      `/projects/${projectId}/members${buildMemberQuery(query)}`,
      authHeaders(token),
    );
  },

  add(projectId: string, input: AddProjectMemberInput, token?: string | null) {
    return apiClient.post<ProjectMember>(
      `/projects/${projectId}/members`,
      input,
      authHeaders(token),
    );
  },

  updateRole(projectId: string, userId: string, input: UpdateProjectMemberRoleInput, token?: string | null) {
    return apiClient.patch<ProjectMember>(
      `/projects/${projectId}/members/${userId}/role`,
      input,
      authHeaders(token),
    );
  },

  remove(projectId: string, userId: string, token?: string | null) {
    return apiClient.delete<DeleteProjectMemberResponse>(
      `/projects/${projectId}/members/${userId}`,
      authHeaders(token),
    );
  },
};
