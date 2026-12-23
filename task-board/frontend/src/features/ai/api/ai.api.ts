import { apiClient } from '../../../lib/api-client';
import type {
  AiConversationsResponse,
  AiEndConversationResponse,
  AiMessagesResponse,
  AiQueryRequest,
  AiQueryResponse,
} from '../types/ai.types';

function authHeaders(token: string | null | undefined): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

export const aiApi = {
  query(input: AiQueryRequest, token?: string | null) {
    return apiClient.post<AiQueryResponse>('/ai/query', input, authHeaders(token));
  },

  getConversations(
    query?: { cursor?: string | null; limit?: number },
    token?: string | null,
  ) {
    const params = new URLSearchParams();
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    if (query?.cursor) params.set('cursor', query.cursor);
    const qs = params.toString();
    return apiClient.get<AiConversationsResponse>(
      `/ai/conversations${qs ? `?${qs}` : ''}`,
      authHeaders(token),
    );
  },

  getMessages(
    threadId: string,
    query?: { cursor?: string | null; limit?: number },
    token?: string | null,
  ) {
    const params = new URLSearchParams();
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    if (query?.cursor) params.set('cursor', query.cursor);
    const qs = params.toString();
    return apiClient.get<AiMessagesResponse>(
      `/ai/conversations/${encodeURIComponent(threadId)}/messages${qs ? `?${qs}` : ''}`,
      authHeaders(token),
    );
  },

  endConversation(threadId: string, token?: string | null) {
    return apiClient.post<AiEndConversationResponse>(
      `/ai/conversations/${encodeURIComponent(threadId)}/end`,
      undefined,
      authHeaders(token),
    );
  },
};
