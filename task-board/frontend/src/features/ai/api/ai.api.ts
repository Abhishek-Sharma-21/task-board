import { apiClient } from '../../../lib/api-client';
import type {
  AiConversationsResponse,
  AiMessagesResponse,
  AiQueryRequest,
  AiQueryResponse,
  AiRecordStaticPromptRequest,
  AiRecordStaticPromptResponse,
} from '../types/ai.types';

function authHeaders(
  token: string | null | undefined,
  signal?: AbortSignal,
): RequestInit {
  return {
    ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    ...(signal ? { signal } : {}),
  };
}

export const aiApi = {
  query(input: AiQueryRequest, token?: string | null, signal?: AbortSignal) {
    return apiClient.post<AiQueryResponse>(
      '/ai/query',
      input,
      authHeaders(token, signal),
    );
  },

  recordStaticPrompt(
    input: AiRecordStaticPromptRequest,
    token?: string | null,
    signal?: AbortSignal,
  ) {
    return apiClient.post<AiRecordStaticPromptResponse>(
      '/ai/static',
      input,
      authHeaders(token, signal),
    );
  },

  getConversations(
    query?: { page?: number; cursor?: string | null; limit?: number },
    token?: string | null,
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams();
    if (query?.page !== undefined) params.set('page', String(query.page));
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    if (query?.cursor) params.set('cursor', query.cursor);
    const qs = params.toString();
    return apiClient.get<AiConversationsResponse>(
      `/ai/conversations${qs ? `?${qs}` : ''}`,
      authHeaders(token, signal),
    );
  },

  getMessages(
    threadId: string,
    query?: { cursor?: string | null; limit?: number },
    token?: string | null,
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams();
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    if (query?.cursor) params.set('cursor', query.cursor);
    const qs = params.toString();
    return apiClient.get<AiMessagesResponse>(
      `/ai/conversations/${encodeURIComponent(threadId)}/messages${qs ? `?${qs}` : ''}`,
      authHeaders(token, signal),
    );
  },

  deleteConversation(
    threadId: string,
    token?: string | null,
    signal?: AbortSignal,
  ) {
    return apiClient.delete<{ message: string; threadId: string }>(
      `/ai/conversations/${encodeURIComponent(threadId)}`,
      authHeaders(token, signal),
    );
  },
};
