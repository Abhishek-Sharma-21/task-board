import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ApiError } from '../../../lib/api-client';
import { useAuthStore } from '../../auth/store/auth.store';
import { tasksApi } from '../../tasks/api/tasks.api';
import type {
  DashboardOverviewResponse,
  DashboardProjectItem,
  MyTaskItem,
} from '../../tasks/types/task.types';
import { aiApi } from '../api/ai.api';
import {
  STATIC_PROMPT_LABELS,
  type AiConversationSummary,
  type AiMessage,
  type AiProjectResult,
  type AiQueryResponse,
  type AiRecordStaticPromptRequest,
  type AiStaticPromptType,
  type AiTaskResult,
} from '../types/ai.types';

const HISTORY_PAGE_SIZE = 20;
const CONVERSATIONS_PAGE_SIZE = 10;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_STATIC_ITEMS = 100;

interface AiState {
  threadId: string | null;
  messages: AiMessage[];
  pendingMessage: string | null;
  awaitingClarification: boolean;
  nextCursor: string | null;
  hasMoreHistory: boolean;
  loadingHistory: boolean;
  loadingOlder: boolean;
  sending: boolean;
  error: string | null;
  switchingThreadId: string | null;
  conversations: AiConversationSummary[];
  conversationPageCursors: (string | null)[];
  conversationsNextCursor: string | null;
  hasMoreConversations: boolean;
  loadingConversations: boolean;
  loadingMoreConversations: boolean;
  conversationsError: string | null;
  deletingConversationId: string | null;
  sendMessage: (
    message: string,
    context?: { organizationId?: string },
  ) => Promise<boolean>;
  sendStaticPrompt: (promptType: AiStaticPromptType) => Promise<boolean>;
  loadHistory: () => Promise<void>;
  loadOlderMessages: () => Promise<void>;
  loadConversations: (options?: { silent?: boolean }) => Promise<void>;
  loadNextConversationsPage: () => Promise<void>;
  loadPreviousConversationsPage: () => Promise<void>;
  deleteConversation: (threadId: string) => Promise<boolean>;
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
  nextCursor: null as string | null,
  hasMoreHistory: false,
  loadingHistory: false,
  loadingOlder: false,
  sending: false,
  error: null as string | null,
  switchingThreadId: null as string | null,
};

const conversationsInitialState = {
  conversations: [] as AiConversationSummary[],
  conversationPageCursors: [null] as (string | null)[],
  conversationsNextCursor: null as string | null,
  hasMoreConversations: false,
  loadingConversations: false,
  loadingMoreConversations: false,
  conversationsError: null as string | null,
  deletingConversationId: null as string | null,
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

function toAiTaskResult(task: MyTaskItem): AiTaskResult {
  return {
    taskId: task.id,
    taskName: task.title,
    projectName: task.projectName,
    projectId: task.projectId,
    boardId: task.boardId,
    organizationId: task.organizationId,
    organizationName: task.organizationName,
    workspaceType: task.workspaceType,
    priority: task.priority,
    status: task.columnType,
    dueDate: task.dueDate,
  };
}

function toAiProjectResult(project: DashboardProjectItem): AiProjectResult {
  return {
    projectId: project.id,
    projectName: project.name,
    organizationId: project.organizationId,
    organizationName: project.organizationName,
    workspaceType: project.workspaceType,
    description: project.description,
    status: project.status,
    priority: project.priority,
    dueDate: project.dueDate,
    boardCount: project.boardCount,
    taskCount: project.taskCount,
  };
}

function isTaskCompleted(task: MyTaskItem) {
  return task.columnType === 'DONE' || Boolean(task.completedAt);
}

function isTaskDueToday(task: MyTaskItem) {
  if (!task.dueDate) return false;

  const dueDate = new Date(task.dueDate);

  if (Number.isNaN(dueDate.getTime())) return false;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfToday.getDate() + 1);

  return dueDate >= startOfToday && dueDate < startOfTomorrow;
}

function buildTaskStaticPayload(tasks: MyTaskItem[]) {
  return {
    items: tasks
      .slice(0, MAX_STATIC_ITEMS)
      .map(toAiTaskResult) as unknown as Array<Record<string, unknown>>,
    total: tasks.length,
  };
}

function buildProjectStaticPayload(projects: DashboardProjectItem[]) {
  return {
    items: projects
      .slice(0, MAX_STATIC_ITEMS)
      .map(toAiProjectResult) as unknown as Array<Record<string, unknown>>,
    total: projects.length,
  };
}

function buildTaskSummary(overview: DashboardOverviewResponse) {
  const stats = overview.taskStats;

  if (stats) {
    return {
      total: stats.total ?? 0,
      completed: stats.completed ?? 0,
      overdue: stats.overdue ?? 0,
      dueSoon: stats.dueSoon ?? 0,
    };
  }

  const tasks = overview.tasks ?? [];
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const overdue = tasks.filter((task) => {
    if (isTaskCompleted(task) || !task.dueDate) return false;
    const dueDate = new Date(task.dueDate);
    return !Number.isNaN(dueDate.getTime()) && dueDate < startOfToday;
  }).length;

  return {
    total: tasks.length,
    completed: tasks.filter(isTaskCompleted).length,
    overdue,
    dueSoon: 0,
  };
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

function buildAssistantMessage(response: AiQueryResponse, createdAt: string): AiMessage {
  return {
    id: localId('assistant'),
    role: 'ASSISTANT',
    content: response.aiResponse || 'I could not generate a response. Please try rephrasing your question.',
    createdAt,
    result: response.awaitingClarification ? [] : normalizeResults(response.result),
    createdProject: response.awaitingClarification ? undefined : response.createdProject,
    awaitingClarification: Boolean(response.awaitingClarification),
  };
}

export const useAiStore = create<AiState>()(
  persist(
    (set, get) => ({
      ...initialState,

      clearError: () => set({ error: null }),

      sendMessage: async (rawMessage, context) => {
        const message = rawMessage.trim().slice(0, MAX_MESSAGE_LENGTH);
        const state = get();
        if (!message || state.sending) return false;

        set({ sending: true, error: null, pendingMessage: message });

        try {
          const response = await aiApi.query(
            {
              message,
              ...(context?.organizationId
                ? { organizationId: context.organizationId }
                : {}),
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
                    createdAt,
                  },
                  ...get().conversations,
                ],
          });

          void get().loadConversations({ silent: true });
          return true;
        } catch (error) {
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

      sendStaticPrompt: async (promptType) => {
        const state = get();
        if (state.sending) return false;

        const label = STATIC_PROMPT_LABELS[promptType];
        set({ sending: true, error: null, pendingMessage: label });

        try {
          const token = getToken();
          let payload: Omit<
            AiRecordStaticPromptRequest,
            'threadId' | 'promptType'
          >;

          if (
            promptType === 'SHOW_MY_TASKS' ||
            promptType === 'SHOW_TODAYS_TASKS'
          ) {
            const tasks = await tasksApi.listMy(token);
            const relevantTasks =
              promptType === 'SHOW_TODAYS_TASKS'
                ? tasks.filter(isTaskDueToday)
                : tasks;
            payload = buildTaskStaticPayload(relevantTasks);
          } else {
            const overview = await tasksApi.dashboard(token);

            if (promptType === 'SHOW_MY_PROJECTS') {
              payload = buildProjectStaticPayload(overview.projects ?? []);
            } else {
              const summary = buildTaskSummary(overview);
              payload = { summary, total: summary.total };
            }
          }

          const response = await aiApi.recordStaticPrompt(
            {
              ...(state.threadId ? { threadId: state.threadId } : {}),
              promptType,
              ...payload,
            },
            token,
          );

          const userMessage = normalizeMessage(response.userMessage);
          const assistantMessage = normalizeMessage(response.assistantMessage);
          const existingConversation = get().conversations.find(
            (conversation) => conversation.threadId === response.threadId,
          );

          set({
            threadId: response.threadId,
            messages: [...get().messages, userMessage, assistantMessage],
            pendingMessage: null,
            awaitingClarification: false,
            sending: false,
            error: null,
            conversations: existingConversation
              ? get().conversations
              : [
                  {
                    threadId: response.threadId,
                    title: userMessage.content.slice(0, 150),
                    preview: assistantMessage.content.slice(0, 140),
                    lastActiveAt: assistantMessage.createdAt,
                    createdAt: userMessage.createdAt,
                  },
                  ...get().conversations,
                ],
          });

          void get().loadConversations({ silent: true });
          return true;
        } catch (error) {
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
            error: getErrorMessage(
              error,
              'Failed to load your task data. Please try again.',
            ),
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
            nextCursor: response.nextCursor,
            hasMoreHistory: response.hasMore,
            awaitingClarification: Boolean(latestAssistant?.awaitingClarification),
            loadingHistory: false,
            switchingThreadId: null,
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
            nextCursor: response.nextCursor,
            hasMoreHistory: response.hasMore,
            loadingOlder: false,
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
            conversationPageCursors: [null],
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

      loadNextConversationsPage: async () => {
        const {
          conversationPageCursors,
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

          set({
            conversations: response.data,
            conversationPageCursors: [
              ...conversationPageCursors,
              conversationsNextCursor,
            ],
            conversationsNextCursor: response.nextCursor,
            hasMoreConversations: response.hasMore,
            loadingMoreConversations: false,
            conversationsError: null,
          });
        } catch (error) {
          if (requestId !== conversationsRequestId) return;
          set({
            loadingMoreConversations: false,
            conversationsError: getConversationsErrorMessage(
              error,
              'Failed to load the next page of chats.',
            ),
          });
        }
      },

      loadPreviousConversationsPage: async () => {
        const {
          conversationPageCursors,
          loadingMoreConversations,
          loadingConversations,
        } = get();

        if (
          conversationPageCursors.length <= 1 ||
          loadingMoreConversations ||
          loadingConversations
        ) {
          return;
        }

        const previousPageCursors = conversationPageCursors.slice(0, -1);
        const cursor = previousPageCursors[previousPageCursors.length - 1];
        const requestId = conversationsRequestId;
        set({ loadingMoreConversations: true, conversationsError: null });

        try {
          const response = await aiApi.getConversations(
            { cursor, limit: CONVERSATIONS_PAGE_SIZE },
            getToken(),
          );

          if (requestId !== conversationsRequestId) return;

          set({
            conversations: response.data,
            conversationPageCursors: previousPageCursors,
            conversationsNextCursor: response.nextCursor,
            hasMoreConversations: response.hasMore,
            loadingMoreConversations: false,
            conversationsError: null,
          });
        } catch (error) {
          if (requestId !== conversationsRequestId) return;
          set({
            loadingMoreConversations: false,
            conversationsError: getConversationsErrorMessage(
              error,
              'Failed to load the previous page of chats.',
            ),
          });
        }
      },

      deleteConversation: async (threadId) => {
        const state = get();
        if (
          state.deletingConversationId ||
          state.sending ||
          state.switchingThreadId
        ) {
          return false;
        }

        set({ deletingConversationId: threadId });

        try {
          await aiApi.deleteConversation(threadId, getToken());
          conversationsRequestId += 1;

          let shouldLoadPreviousPage = false;
          set((current) => {
            const isActive = current.threadId === threadId;
            if (isActive) activeRequestId += 1;
            shouldLoadPreviousPage =
              current.conversations.length === 1 &&
              current.conversationPageCursors.length > 1;

            return {
              ...(isActive ? activeInitialState : {}),
              conversations: current.conversations.filter(
                (conversation) => conversation.threadId !== threadId,
              ),
              loadingConversations: false,
              loadingMoreConversations: false,
              deletingConversationId: null,
            };
          });

          if (shouldLoadPreviousPage) {
            await get().loadPreviousConversationsPage();
          }

          return true;
        } catch (error) {
          set({ deletingConversationId: null });
          throw error;
        }
      },

      openConversation: async (threadId) => {
        const state = get();
        if (state.sending) return;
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
            nextCursor: response.nextCursor,
            hasMoreHistory: response.hasMore,
            awaitingClarification: Boolean(latestAssistant?.awaitingClarification),
            loadingHistory: false,
            switchingThreadId: null,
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
        if (state.sending) return;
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
