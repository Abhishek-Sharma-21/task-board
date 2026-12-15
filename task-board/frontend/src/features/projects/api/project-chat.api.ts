import { apiClient } from '../../../lib/api-client';
import type {
  ProjectChatDeleteResponse,
  ProjectChatMessage,
  ProjectChatMessagesResponse,
  ProjectChatRealtimeTokenResponse,
  ProjectFileRecord,
  ProjectFilesListResponse,
} from '../types/project.types';

function authHeaders(token: string | null | undefined): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

export const projectChatApi = {
  listMessages(
    projectId: string,
    query?: { page?: number; limit?: number },
    token?: string | null,
  ) {
    const params = new URLSearchParams();
    if (query?.page !== undefined) params.set('page', String(query.page));
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    const qs = params.toString();
    return apiClient.get<ProjectChatMessagesResponse>(
      `/projects/${projectId}/chat/messages${qs ? `?${qs}` : ''}`,
      authHeaders(token),
    );
  },

  sendMessage(
    projectId: string,
    input: { body?: string; fileIds?: string[] },
    token?: string | null,
  ) {
    return apiClient.post<ProjectChatMessage>(
      `/projects/${projectId}/chat/messages`,
      input,
      authHeaders(token),
    );
  },

  editMessage(projectId: string, messageId: string, body: string, token?: string | null) {
    return apiClient.patch<ProjectChatMessage>(
      `/projects/${projectId}/chat/messages/${messageId}`,
      { body },
      authHeaders(token),
    );
  },

  deleteMessage(projectId: string, messageId: string, token?: string | null) {
    return apiClient.delete<ProjectChatDeleteResponse>(
      `/projects/${projectId}/chat/messages/${messageId}`,
      authHeaders(token),
    );
  },

  createRealtimeToken(projectId: string, token?: string | null) {
    return apiClient.post<ProjectChatRealtimeTokenResponse>(
      `/projects/${projectId}/chat/token`,
      undefined,
      authHeaders(token),
    );
  },
};

export const projectFilesApi = {
  list(
    projectId: string,
    query?: { page?: number; limit?: number; search?: string },
    token?: string | null,
  ) {
    const params = new URLSearchParams();
    if (query?.page !== undefined) params.set('page', String(query.page));
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    if (query?.search?.trim()) params.set('search', query.search.trim());
    const qs = params.toString();
    return apiClient.get<ProjectFilesListResponse>(
      `/projects/${projectId}/files${qs ? `?${qs}` : ''}`,
      authHeaders(token),
    );
  },

  upload(projectId: string, file: File, token?: string | null) {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post<ProjectFileRecord>(
      `/projects/${projectId}/files`,
      formData,
      authHeaders(token),
    );
  },

  downloadBlob(
    projectId: string,
    fileId: string,
    inline = false,
    token?: string | null,
  ) {
    const qs = inline ? '?inline=1' : '';
    return apiClient.blob(
      `/projects/${projectId}/files/${fileId}/download${qs}`,
      authHeaders(token),
    );
  },

  remove(projectId: string, fileId: string, token?: string | null) {
    return apiClient.delete<{ message: string; id: string }>(
      `/projects/${projectId}/files/${fileId}`,
      authHeaders(token),
    );
  },
};
