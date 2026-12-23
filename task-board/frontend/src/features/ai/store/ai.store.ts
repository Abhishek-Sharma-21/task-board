import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ApiError } from '../../../lib/api-client';
import { useAuthStore } from '../../auth/store/auth.store';
import { aiApi } from '../api/ai.api';
import type {
  AiConversationSummary,
  AiMessage,
  AiQueryResponse,
  AiTaskResult,
} from '../types/ai.types';

const HISTORY_PAGE_SIZE = 20;
const CONVERSATIONS_PAGE_SIZE = 20;
const MAX_MESSAGE_LENGTH = 1000;

interface AiState {
  threadId: string | null;
  messages: AiMessage[];
  pendingMessage: string | null;
  awaitingClarification: boolean;
  endedAt: string | null;
  nextCursor: string | null;
  hasMoreHistory: boolean;
  loadingHistory: boolean;
  loadingOlder: boolean;
  sending: boolean;
  ending: boolean;
  error: string | null;
  switchingThreadId: string | null;
  conversations: AiConversationSummary[];
  conversationsNextCursor: string | null;
  hasMoreConversations: boolean;
  loadingConversations: boolean;
  loadingMoreConversations: boolean;
  conversationsError: string | null;
  sendMessage: (message: string) => Promise<boolean>;
  loadHistory: () => Promise<void>;
  loadOlderMessages: () => Promise<void>;
  endConversation: () => Promise<void>;
  loadConversations: (options?: { silent?: boolean }) => Promise<void>;
  loadMoreConversations: () => Promise<void>;
  openConversation: (threadId: string) => Promise<void>;
  startNewConversation: () => void;
  clearError: () => void;
  reset: () => void;
}

const activeInitialState = {
  threadId: null as string | null,
  messages: [] as AiMessage[],
  pendingMessage: null as string | null,
  awaitingClarification: false,
  endedAt: null as string | null,
  nextCursor: null as string | null,
  hasMoreHistory: false,
  loadingHistory: false,
  loadingOlder: false,
  sending: false,
  ending: false,
  error: null as string | null,
  switchingThreadId: null as string | null,
};

const conversationsInitialState = {
  conversations: [] as AiConversationSummary[],
  conversationsNextCursor: null as string | null,
  hasMoreConversations: false,
  loadingConversations: false,
  loadingMoreConversations: false,
  conversationsError: null as string | null,
};

const initialState = {
  ...activeInitialState,
  ...conversationsInitialState,
};

let localMessageCounter = 0;
let activeRequestId = 0;
let conversationsRequestId = 0;

function localId(prefix: string) {
  localMessageCounter += 1;
  return `${prefix}-${Date.now()}-${localMessageCounter}`;
}

function getToken() {
  return useAuthStore.getState().accessToken;
}

function normalizeResults(result: unknown): AiTaskResult[] {
  return Array.isArray(result) ? (result as AiTaskResult[]) : [];
}

function normalizeMessage(message: AiMessage): AiMessage {
  return {
    ...message,
    result: normalizeResults(message.result),
    awaitingClarification: Boolean(message.awaitingClarification),
  };
}

function isEndedError(error: unknown) {
  return (
    error instanceof ApiError &&
    error.status === 400 &&
    error.message.toLowerCase().includes('ended')
  );
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Your session expired. Please sign in again.';
    if (error.status === 404) return 'Conversation not found. Start a new chat to continue.';
    if (error.status === 429) return 'Too many requests. Please wait a moment and try again.';
    if (error.status >= 500) return 'The AI assistant is temporarily unavailable. Please try again shortly.';
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    if (error.message.toLowerCase().includes('failed to fetch')) {
      return 'Unable to reach the server. Check your connection and try again.';
    }
    return error.message;
  }
  return fallback;
}

function getConversationsErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Your session expired. Please sign in again.';
    if (error.status >= 500) {
      return 'Unable to load recent chats right now. Please try again shortly.';
    }
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    if (error.message.toLowerCase().includes('failed to fetch')) {
      return 'Unable to reach the server. Check your connection and try again.';
    }
    return error.message;
  }
  return fallback;
}

function mergeOlderMessages(current: AiMessage[], older: AiMessage[]): AiMessage[] {
  const seen = new Set(older.map((message) => message.id));
  return [...older, ...current.filter((message) => !seen.has(message.id))];
}

function updateConversationEndedAt(
  conversations: AiConversationSummary[],
  threadId: string | null,
  endedAt: string | null,
): AiConversationSummary[] {
  if (!threadId || !endedAt) return conversations;
  return conversations.map((conversation) =>
    conversation.threadId === threadId
      ? { ...conversation, endedAt: conversation.endedAt ?? endedAt }
      : conversation,
  );
}

function buildAssistantMessage(response: AiQueryResponse, createdAt: string): AiMessage {
  return {
    id: localId('assistant'),
    role: 'ASSISTANT',
    content: response.aiResponse || 'I could not generate a response. Please try rephrasing your question.',
    createdAt,
    result: response.awaitingClarification ? [] : normalizeResults(response.result),
    awaitingClarification: Boolean(response.awaitingClarification),
  };
}

export const useAiStore = create<AiState>()(
  persist(
    (set, get) => ({
      ...initialState,

      clearError: () => set({ error: null }),

      sendMessage: async (rawMessage) => {
        const message = rawMessage.trim().slice(0, MAX_MESSAGE_LENGTH);
        const state = get();
        if (!message || state.sending || state.ending) return false;
        if (state.endedAt) {
          set({ error: 'This conversation has ended. Start a new chat to continue.' });
          return false;
        }

        set({ sending: true, error: null, pendingMessage: message });

        try {
          const response = await aiApi.query(
            {
              message,
              ...(state.threadId ? { threadId: state.threadId } : {}),
            },
            getToken(),
          );

          const now = Date.now();
          const createdAt = new Date(now).toISOString();
          const userMessage: AiMessage = {
            id: localId('user'),
            role: 'USER',
            content: message,
            createdAt,
          };
          const assistantMessage = buildAssistantMessage(
            response,
            new Date(now + 1).toISOString(),
          );
          const existingConversation = get().conversations.find(
            (conversation) => conversation.threadId === response.threadId,
          );

          set({
            threadId: response.threadId,
            messages: [...get().messages, userMessage, assistantMessage],
            pendingMessage: null,
            awaitingClarification: Boolean(response.awaitingClarification),
            endedAt: null,
            sending: false,
            error: null,
            conversations: existingConversation
              ? get().conversations
              : [
                  {
                    threadId: response.threadId,
                    title: message.slice(0, 150),
                    preview: assistantMessage.content.slice(0, 140),
                    lastActiveAt: createdAt,
                    endedAt: null,
                    createdAt,
                  },
                  ...get().conversations,
                ],
          });

          void get().loadConversations({ silent: true });
          return true;
        } catch (error) {
          if (isEndedError(error)) {
            const endedAt = new Date().toISOString();
            set({
              sending: false,
              pendingMessage: null,
              awaitingClarification: false,
              endedAt,
              error: null,
              conversations: updateConversationEndedAt(
                get().conversations,
                state.threadId,
                endedAt,
              ),
            });
            void get().loadConversations({ silent: true });
            return false;
          }

          if (error instanceof ApiError && error.status === 404) {
            activeRequestId += 1;
            set((current) => ({
              ...activeInitialState,
              error: 'Conversation not found. Start a new chat to continue.',
              conversations: current.conversations.filter(
                (conversation) => conversation.threadId !== state.threadId,
              ),
            }));
            return false;
          }

          set({
            sending: false,
            pendingMessage: null,
            error: getErrorMessage(error, 'Failed to send your message. Please try again.'),
          });
          return false;
        }
      },

      loadHistory: async () => {
        const { threadId, loadingHistory } = get();
        if (!threadId || loadingHistory) return;

        const requestId = ++activeRequestId;
        set({ loadingHistory: true, error: null });

        try {
          const response = await aiApi.getMessages(
            threadId,
            { limit: HISTORY_PAGE_SIZE },
            getToken(),
          );

          if (requestId !== activeRequestId) return;

          const messages = response.data.map(normalizeMessage);
          const latestAssistant = [...messages]
            .reverse()
            .find((message) => message.role === 'ASSISTANT');

          set({
            messages,
            endedAt: response.endedAt,
            nextCursor: response.nextCursor,
            hasMoreHistory: response.hasMore,
            awaitingClarification:
              !response.endedAt && Boolean(latestAssistant?.awaitingClarification),
            loadingHistory: false,
            switchingThreadId: null,
            conversations: updateConversationEndedAt(
              get().conversations,
              threadId,
              response.endedAt,
            ),
            error: null,
          });
        } catch (error) {
          if (requestId !== activeRequestId) return;

          if (error instanceof ApiError && error.status === 404) {
            set((current) => ({
              ...activeInitialState,
              error: 'Conversation not found. Start a new chat to continue.',
              conversations: current.conversations.filter(
                (conversation) => conversation.threadId !== threadId,
              ),
            }));
            return;
          }

          if (error instanceof ApiError && error.status === 400) {
            set({ ...activeInitialState });
            return;
          }

          set({
            loadingHistory: false,
            switchingThreadId: null,
            error: getErrorMessage(error, 'Failed to load conversation history.'),
          });
        }
      },

      loadOlderMessages: async () => {
        const { threadId, nextCursor, loadingOlder, loadingHistory } = get();
        if (!threadId || !nextCursor || loadingOlder || loadingHistory) return;

        const requestId = activeRequestId;
        set({ loadingOlder: true, error: null });

        try {
          const response = await aiApi.getMessages(
            threadId,
            { limit: HISTORY_PAGE_SIZE, cursor: nextCursor },
            getToken(),
          );

          if (requestId !== activeRequestId) return;

          set({
            messages: mergeOlderMessages(
              get().messages,
              response.data.map(normalizeMessage),
            ),
            endedAt: get().endedAt ?? response.endedAt,
            nextCursor: response.nextCursor,
            hasMoreHistory: response.hasMore,
            loadingOlder: false,
            conversations: updateConversationEndedAt(
              get().conversations,
              threadId,
              response.endedAt,
            ),
            error: null,
          });
        } catch (error) {
          if (requestId !== activeRequestId) return;
          set({
            loadingOlder: false,
            error: getErrorMessage(error, 'Failed to load older messages.'),
          });
        }
      },

      endConversation: async () => {
        const { threadId, ending } = get();
        if (!threadId || ending) return;

        set({ ending: true, error: null });

        try {
          const response = await aiApi.endConversation(threadId, getToken());
          if (get().threadId !== threadId) return;
          set({
            endedAt: response.endedAt,
            awaitingClarification: false,
            ending: false,
            error: null,
            conversations: updateConversationEndedAt(
              get().conversations,
              threadId,
              response.endedAt,
            ),
          });
          void get().loadConversations({ silent: true });
        } catch (error) {
          if (get().threadId !== threadId) return;
          set({
            ending: false,
            error: getErrorMessage(error, 'Failed to end the conversation.'),
          });
        }
      },

      loadConversations: async (options) => {
        const silent = Boolean(options?.silent);
        const state = get();
        if (!silent && state.loadingConversations) return;

        const requestId = ++conversationsRequestId;
        if (!silent) {
          set({ loadingConversations: true, conversationsError: null });
        }

        try {
          const response = await aiApi.getConversations(
            { limit: CONVERSATIONS_PAGE_SIZE },
            getToken(),
          );

          if (requestId !== conversationsRequestId) return;

          set({
            conversations: response.data,
            conversationsNextCursor: response.nextCursor,
            hasMoreConversations: response.hasMore,
            loadingConversations: false,
            loadingMoreConversations: false,
            conversationsError: null,
          });
        } catch (error) {
          if (requestId !== conversationsRequestId) return;

          set((current) => ({
            loadingConversations: false,
            loadingMoreConversations: false,
            conversationsError:
              silent && current.conversations.length > 0
                ? null
                : getConversationsErrorMessage(
                    error,
                    'Failed to load recent chats.',
                  ),
          }));
        }
      },

      loadMoreConversations: async () => {
        const {
          conversationsNextCursor,
          loadingMoreConversations,
          loadingConversations,
        } = get();

        if (
          !conversationsNextCursor ||
          loadingMoreConversations ||
          loadingConversations
        ) {
          return;
        }

        const requestId = conversationsRequestId;
        set({ loadingMoreConversations: true, conversationsError: null });

        try {
          const response = await aiApi.getConversations(
            {
              cursor: conversationsNextCursor,
              limit: CONVERSATIONS_PAGE_SIZE,
            },
            getToken(),
          );

          if (requestId !== conversationsRequestId) return;

          set((current) => {
            const seen = new Set(
              current.conversations.map((conversation) => conversation.threadId),
            );
            const nextConversations = response.data.filter(
              (conversation) => !seen.has(conversation.threadId),
            );

            return {
              conversations: [...current.conversations, ...nextConversations],
              conversationsNextCursor: response.nextCursor,
              hasMoreConversations: response.hasMore,
              loadingMoreConversations: false,
              conversationsError: null,
            };
          });
        } catch (error) {
          if (requestId !== conversationsRequestId) return;
          set({
            loadingMoreConversations: false,
            conversationsError: getConversationsErrorMessage(
              error,
              'Failed to load more chats.',
            ),
          });
        }
      },

      openConversation: async (threadId) => {
        const state = get();
        if (state.sending || state.ending) return;
        if (state.switchingThreadId === threadId) return;
        if (state.threadId === threadId && state.loadingHistory) return;
        if (state.threadId === threadId && state.messages.length > 0) {
          if (state.error || state.switchingThreadId) {
            set({ error: null, switchingThreadId: null });
          }
          return;
        }

        const requestId = ++activeRequestId;
        set({
          ...activeInitialState,
          threadId,
          loadingHistory: true,
          switchingThreadId: threadId,
          conversations: get().conversations,
        });

        try {
          const response = await aiApi.getMessages(
            threadId,
            { limit: HISTORY_PAGE_SIZE },
            getToken(),
          );

          if (requestId !== activeRequestId) return;

          const messages = response.data.map(normalizeMessage);
          const latestAssistant = [...messages]
            .reverse()
            .find((message) => message.role === 'ASSISTANT');

          set({
            messages,
            endedAt: response.endedAt,
            nextCursor: response.nextCursor,
            hasMoreHistory: response.hasMore,
            awaitingClarification:
              !response.endedAt && Boolean(latestAssistant?.awaitingClarification),
            loadingHistory: false,
            switchingThreadId: null,
            conversations: updateConversationEndedAt(
              get().conversations,
              threadId,
              response.endedAt,
            ),
            error: null,
          });
        } catch (error) {
          if (requestId !== activeRequestId) return;

          if (error instanceof ApiError && error.status === 404) {
            set((current) => ({
              ...activeInitialState,
              error: 'Conversation not found. Start a new chat to continue.',
              conversations: current.conversations.filter(
                (conversation) => conversation.threadId !== threadId,
              ),
            }));
            return;
          }

          set({
            loadingHistory: false,
            switchingThreadId: null,
            error: getErrorMessage(error, 'Failed to load conversation history.'),
          });
        }
      },

      startNewConversation: () => {
        const state = get();
        if (state.sending || state.ending) return;
        activeRequestId += 1;
        set({ ...activeInitialState, conversations: get().conversations });
      },

      reset: () => {
        activeRequestId += 1;
        conversationsRequestId += 1;
        set({
          ...activeInitialState,
          ...conversationsInitialState,
        });
      },
    }),
    {
      name: 'ai-assistant-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ threadId: state.threadId }),
    },
  ),
);
