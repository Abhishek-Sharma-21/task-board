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
  type AiConversationsResponse,
  type AiMessage,
  type AiProjectResult,
  type AiQueryResponse,
  type AiRecordStaticPromptRequest,
  type AiStaticPromptType,
  type AiTaskResult,
} from '../types/ai.types';

const HISTORY_PAGE_SIZE = 20;
export const CONVERSATIONS_PAGE_SIZE = 10;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_STATIC_ITEMS = 100;

interface AiState {
  threadId: string | null;
  messages: AiMessage[];
  pendingMessage: string | null;
  pendingPromptType: AiStaticPromptType | null;
  awaitingClarification: boolean;
  nextCursor: string | null;
  hasMoreHistory: boolean;
  loadingHistory: boolean;
  loadingOlder: boolean;
  sending: boolean;
  isPaused: boolean;
  error: string | null;
  switchingThreadId: string | null;
  conversations: AiConversationSummary[];
  conversationPage: number;
  conversationTotalPages: number;
  conversationTotalCount: number;
  hasNextConversationsPage: boolean;
  hasPreviousConversationsPage: boolean;
  loadingConversations: boolean;
  loadingMoreConversations: boolean;
  conversationsError: string | null;
  deletingConversationId: string | null;
  sendMessage: (
    message: string,
    context?: { organizationId?: string },
  ) => Promise<boolean>;
  stopMessage: () => Promise<string>;
  sendStaticPrompt: (promptType: AiStaticPromptType) => Promise<boolean>;
  loadHistory: () => Promise<void>;
  loadOlderMessages: () => Promise<void>;
  loadConversations: (options?: { silent?: boolean }) => Promise<void>;
  loadConversationsPage: (page: number) => Promise<void>;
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
  pendingPromptType: null as AiStaticPromptType | null,
  awaitingClarification: false,
  nextCursor: null as string | null,
  hasMoreHistory: false,
  loadingHistory: false,
  loadingOlder: false,
  sending: false,
  isPaused: false,
  error: null as string | null,
  switchingThreadId: null as string | null,
};

const conversationsInitialState = {
  conversations: [] as AiConversationSummary[],
  conversationPage: 1 as number,
  conversationTotalPages: 1 as number,
  conversationTotalCount: 0 as number,
  hasNextConversationsPage: false as boolean,
  hasPreviousConversationsPage: false as boolean,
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
let chatRequestId = 0;
let historyRequestId = 0;
let conversationsRequestId = 0;
let chatAbortController: AbortController | null = null;
let historyAbortController: AbortController | null = null;
let conversationsAbortController: AbortController | null = null;
let deleteAbortController: AbortController | null = null;

function localId(prefix: string) {
  localMessageCounter += 1;
  return `${prefix}-${Date.now()}-${localMessageCounter}`;
}

function getToken() {
  return useAuthStore.getState().accessToken;
}

function beginChatRequest() {
  chatAbortController?.abort();
  const controller = new AbortController();
  chatAbortController = controller;
  return { controller, requestId: ++chatRequestId };
}

function cancelChatRequest() {
  chatRequestId += 1;
  chatAbortController?.abort();
  chatAbortController = null;
}

function releaseChatController(controller: AbortController) {
  if (chatAbortController === controller) {
    chatAbortController = null;
  }
}

function beginHistoryRequest() {
  historyAbortController?.abort();
  const controller = new AbortController();
  historyAbortController = controller;
  return { controller, requestId: ++historyRequestId };
}

function cancelHistoryRequest() {
  historyRequestId += 1;
  historyAbortController?.abort();
  historyAbortController = null;
}

function releaseHistoryController(controller: AbortController) {
  if (historyAbortController === controller) {
    historyAbortController = null;
  }
}

function beginConversationsRequest() {
  conversationsAbortController?.abort();
  const controller = new AbortController();
  conversationsAbortController = controller;
  return { controller, requestId: ++conversationsRequestId };
}

function cancelConversationsRequest() {
  conversationsRequestId += 1;
  conversationsAbortController?.abort();
  conversationsAbortController = null;
}

function releaseConversationsController(controller: AbortController) {
  if (conversationsAbortController === controller) {
    conversationsAbortController = null;
  }
}

function beginDeleteRequest() {
  deleteAbortController?.abort();
  const controller = new AbortController();
  deleteAbortController = controller;
  return controller;
}

function cancelDeleteRequest() {
  deleteAbortController?.abort();
  deleteAbortController = null;
}

function releaseDeleteController(controller: AbortController) {
  if (deleteAbortController === controller) {
    deleteAbortController = null;
  }
}

function isAbortError(error: unknown, signal?: AbortSignal) {
  if (signal?.aborted) return true;
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: unknown; message?: unknown };
  if (candidate.name === 'AbortError') return true;
  return (
    typeof candidate.message === 'string' &&
    candidate.message.toLowerCase().includes('aborted')
  );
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

function normalizeConversationSummary(
  conversation: AiConversationSummary,
): AiConversationSummary {
  return {
    ...conversation,
    title: conversation.title?.trim() || 'New conversation',
    preview: conversation.preview ?? '',
    lastActiveAt:
      conversation.lastActiveAt ??
      conversation.updatedAt ??
      conversation.createdAt,
  };
}

function pickLatestDate(first?: string, second?: string) {
  if (!first) return second;
  if (!second) return first;
  const firstTime = new Date(first).getTime();
  const secondTime = new Date(second).getTime();
  if (Number.isNaN(firstTime)) return second;
  if (Number.isNaN(secondTime)) return first;
  return firstTime >= secondTime ? first : second;
}

function parseConversationsResponse(
  response: AiConversationsResponse,
  requestedPage: number,
  previousConversations: AiConversationSummary[] = [],
) {
  const isLegacyArray = Array.isArray(response);
  const list = isLegacyArray ? response : response.data ?? [];
  const pagination = isLegacyArray ? undefined : response.pagination;
  const previousById = new Map(
    previousConversations.map((conversation) => [
      conversation.threadId,
      conversation,
    ]),
  );
  const conversations = list.map((item) => {
    const normalized = normalizeConversationSummary(item);
    const previous = previousById.get(normalized.threadId);
    if (!previous) return normalized;

    return {
      ...normalized,
      preview: normalized.preview || previous.preview || '',
      lastActiveAt:
        pickLatestDate(normalized.lastActiveAt, previous.lastActiveAt) ??
        normalized.lastActiveAt,
    };
  });
  const total = pagination?.total ?? conversations.length;
  const totalPages = pagination ? Math.max(pagination.totalPages, 1) : 1;
  const page = pagination
    ? Math.min(Math.max(pagination.page || requestedPage, 1), totalPages)
    : 1;

  return {
    conversations,
    conversationPage: page,
    conversationTotalPages: totalPages,
    conversationTotalCount: total,
    hasNextConversationsPage: pagination?.hasNextPage ?? false,
    hasPreviousConversationsPage: pagination?.hasPreviousPage ?? false,
  };
}

function applyConversationActivity(
  current: Pick<AiState, 'conversations' | 'conversationTotalCount'>,
  input: {
    threadId: string;
    title: string;
    preview: string;
    activeAt: string;
  },
) {
  const conversations = current.conversations ?? [];
  const existing = conversations.find(
    (conversation) => conversation.threadId === input.threadId,
  );
  const optimistic: AiConversationSummary = existing
    ? {
        ...existing,
        preview: input.preview,
        lastActiveAt: input.activeAt,
      }
    : {
        threadId: input.threadId,
        title: input.title,
        preview: input.preview,
        lastActiveAt: input.activeAt,
        createdAt: input.activeAt,
      };
  const previousTotal = Math.max(
    current.conversationTotalCount ?? 0,
    conversations.length,
  );
  const totalCount = existing ? previousTotal : previousTotal + 1;
  const totalPages = Math.max(
    Math.ceil(totalCount / CONVERSATIONS_PAGE_SIZE),
    1,
  );

  return {
    conversations: [
      optimistic,
      ...conversations.filter(
        (conversation) => conversation.threadId !== input.threadId,
      ),
    ].slice(0, CONVERSATIONS_PAGE_SIZE),
    conversationPage: 1,
    conversationTotalPages: totalPages,
    conversationTotalCount: totalCount,
    hasPreviousConversationsPage: false,
    hasNextConversationsPage: totalPages > 1,
  };
}

function mergeOlderMessages(current: AiMessage[], older: AiMessage[]): AiMessage[] {
  const seen = new Set(older.map((message) => message.id));
  return [...older, ...current.filter((message) => !seen.has(message.id))];
}

function buildAssistantMessage(response: AiQueryResponse, createdAt: string): AiMessage {
  return {
    id: localId('assistant'),
    role: 'ASSISTANT',
    content: response.response || 'I could not generate a response. Please try rephrasing your question.',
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

        const { controller, requestId } = beginChatRequest();
        set({
          sending: true,
          isPaused: false,
          error: null,
          pendingMessage: message,
          pendingPromptType: null,
        });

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
            controller.signal,
          );
          const resolvedThreadId =
            response.threadId || state.threadId || `thread-${Date.now()}`;

          if (requestId !== chatRequestId || controller.signal.aborted) {
            releaseChatController(controller);
            void get().loadConversations({ silent: true });
            const latest = get();
            if (latest.threadId === resolvedThreadId && !latest.sending) {
              void latest.loadHistory();
            }
            return false;
          }

          releaseChatController(controller);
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

          const current = get();
          const conversationState = applyConversationActivity(
            {
              conversations: current.conversations ?? [],
              conversationTotalCount: current.conversationTotalCount ?? 0,
            },
            {
              threadId: resolvedThreadId,
              title: message.slice(0, 150),
              preview: assistantMessage.content.slice(0, 140),
              activeAt: createdAt,
            },
          );

          set({
            threadId: resolvedThreadId,
            messages: [...(get().messages ?? []), userMessage, assistantMessage],
            pendingMessage: null,
            pendingPromptType: null,
            awaitingClarification: Boolean(response.awaitingClarification),
            sending: false,
            isPaused: false,
            error: null,
            ...conversationState,
          });

          void get().loadConversations({ silent: true });
          return true;
        } catch (error) {
          releaseChatController(controller);

          if (isAbortError(error, controller.signal)) {
            if (requestId === chatRequestId) {
              set({
                sending: false,
                isPaused: false,
                pendingMessage: null,
                pendingPromptType: null,
              });
            }
            return false;
          }

          if (requestId !== chatRequestId) return false;

          if (error instanceof ApiError && error.status === 404) {
            chatRequestId += 1;
            cancelHistoryRequest();
            set((current) => ({
              ...activeInitialState,
              error: 'Conversation not found. Start a new chat to continue.',
              conversations: (current.conversations ?? []).filter(
                (conversation) => conversation.threadId !== state.threadId,
              ),
            }));
            return false;
          }

          set({
            sending: false,
            isPaused: false,
            pendingMessage: null,
            pendingPromptType: null,
            error: getErrorMessage(error, 'Failed to send your message. Please try again.'),
          });
          return false;
        }
      },

      stopMessage: async () => {
        const state = get();
        const restoreMessage = state.pendingPromptType
          ? ''
          : (state.pendingMessage ?? '');
        cancelChatRequest();
        set({
          isPaused: false,
          sending: false,
          pendingMessage: null,
          pendingPromptType: null,
        });
        return restoreMessage;
      },

      sendStaticPrompt: async (promptType) => {
        const state = get();
        if (state.sending) return false;

        const label = STATIC_PROMPT_LABELS[promptType];
        const { controller, requestId } = beginChatRequest();
        set({
          sending: true,
          isPaused: false,
          error: null,
          pendingMessage: label,
          pendingPromptType: promptType,
        });

        let savingToHistory = false;

        try {
          const token = getToken();
          let recordInput: Omit<AiRecordStaticPromptRequest, 'threadId'>;

          if (
            promptType === 'SHOW_MY_TASKS' ||
            promptType === 'SHOW_TODAYS_TASKS'
          ) {
            const tasks = await tasksApi.listMy(
              token,
              undefined,
              controller.signal,
            );
            const relevantTasks =
              promptType === 'SHOW_TODAYS_TASKS'
                ? tasks.filter(isTaskDueToday)
                : tasks;

            recordInput = {
              promptType,
              ...buildTaskStaticPayload(relevantTasks),
            };
          } else {
            const overview = await tasksApi.dashboard(
              token,
              undefined,
              controller.signal,
            );

            if (promptType === 'SHOW_MY_PROJECTS') {
              recordInput = {
                promptType,
                ...buildProjectStaticPayload(overview.projects ?? []),
              };
            } else {
              const summary = buildTaskSummary(overview);

              recordInput = {
                promptType,
                summary,
                total: summary.total,
              };
            }
          }

          if (requestId !== chatRequestId || controller.signal.aborted) {
            releaseChatController(controller);
            void get().loadConversations({ silent: true });
            return false;
          }

          savingToHistory = true;
          const activeThreadId = get().threadId ?? state.threadId;
          const recordResponse = await aiApi.recordStaticPrompt(
            {
              ...(activeThreadId ? { threadId: activeThreadId } : {}),
              ...recordInput,
            },
            token,
            controller.signal,
          );

          if (requestId !== chatRequestId || controller.signal.aborted) {
            releaseChatController(controller);
            void get().loadConversations({ silent: true });
            return false;
          }

          releaseChatController(controller);
          const userMessage = normalizeMessage(recordResponse.userMessage);
          const assistantMessage = normalizeMessage(
            recordResponse.assistantMessage,
          );
          const resolvedThreadId = recordResponse.threadId;
          const current = get();
          const conversationState = applyConversationActivity(
            {
              conversations: current.conversations ?? [],
              conversationTotalCount: current.conversationTotalCount ?? 0,
            },
            {
              threadId: resolvedThreadId,
              title: label.slice(0, 150),
              preview: assistantMessage.content.slice(0, 140),
              activeAt:
                assistantMessage.createdAt ||
                userMessage.createdAt ||
                new Date().toISOString(),
            },
          );

          set({
            threadId: resolvedThreadId,
            messages: [
              ...(current.messages ?? []),
              userMessage,
              assistantMessage,
            ],
            pendingMessage: null,
            pendingPromptType: null,
            awaitingClarification: false,
            sending: false,
            isPaused: false,
            error: null,
            ...conversationState,
          });

          void get().loadConversations({ silent: true });
          return true;
        } catch (error) {
          releaseChatController(controller);

          if (isAbortError(error, controller.signal)) {
            if (requestId === chatRequestId) {
              set({
                sending: false,
                isPaused: false,
                pendingMessage: null,
                pendingPromptType: null,
              });
            }
            return false;
          }

          if (requestId !== chatRequestId) return false;

          set({
            sending: false,
            isPaused: false,
            pendingMessage: null,
            pendingPromptType: null,
            error: getErrorMessage(
              error,
              savingToHistory
                ? 'Failed to save this response to your chat history. Please try again.'
                : 'Failed to load your task data. Please try again.',
            ),
          });
          return false;
        }
      },

      loadHistory: async () => {
        const { threadId, loadingHistory } = get();
        if (!threadId || loadingHistory) return;

        const { controller, requestId } = beginHistoryRequest();
        set({ loadingHistory: true, loadingOlder: false, error: null });

        try {
          const response = await aiApi.getMessages(
            threadId,
            { limit: HISTORY_PAGE_SIZE },
            getToken(),
            controller.signal,
          );

          releaseHistoryController(controller);

          if (controller.signal.aborted || requestId !== historyRequestId) {
            return;
          }

          // Backend returns { threadId, title, messages: [...] }
          // Frontend expects { data: AiMessage[], nextCursor, hasMore }
          const rawMessages = Array.isArray(response)
            ? response
            : response.messages ?? response.data ?? [];
          const messages = rawMessages.map(normalizeMessage);
          const latestAssistant = [...(messages ?? [])]
            .reverse()
            .find((message) => message.role === 'ASSISTANT');

          set({
            messages,
            nextCursor: response.nextCursor ?? null,
            hasMoreHistory: response.hasMore ?? false,
            awaitingClarification: Boolean(latestAssistant?.awaitingClarification),
            loadingHistory: false,
            loadingOlder: false,
            switchingThreadId: null,
            error: null,
          });
        } catch (error) {
          releaseHistoryController(controller);

          if (isAbortError(error, controller.signal)) {
            if (requestId === historyRequestId) {
              set({
                loadingHistory: false,
                loadingOlder: false,
                switchingThreadId: null,
              });
            }
            return;
          }

          if (requestId !== historyRequestId) return;

          if (error instanceof ApiError && error.status === 404) {
            historyRequestId += 1;
            set((current) => ({
              ...activeInitialState,
              error: 'Conversation not found. Start a new chat to continue.',
              conversations: (current.conversations ?? []).filter(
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

        const { controller, requestId } = beginHistoryRequest();
        set({ loadingOlder: true, error: null });

        try {
          const response = await aiApi.getMessages(
            threadId,
            { limit: HISTORY_PAGE_SIZE, cursor: nextCursor },
            getToken(),
            controller.signal,
          );

          releaseHistoryController(controller);

          if (controller.signal.aborted || requestId !== historyRequestId) {
            return;
          }

          const rawMessages: AiMessage[] = Array.isArray(response)
            ? response
            : response.messages ?? response.data ?? [];
          set({
            messages: mergeOlderMessages(
              get().messages,
              rawMessages.map(normalizeMessage),
            ),
            nextCursor: response.nextCursor,
            hasMoreHistory: response.hasMore,
            loadingOlder: false,
            error: null,
          });
        } catch (error) {
          releaseHistoryController(controller);

          if (isAbortError(error, controller.signal)) {
            if (requestId === historyRequestId) {
              set({ loadingOlder: false });
            }
            return;
          }

          if (requestId !== historyRequestId) return;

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
        const { controller, requestId } = beginConversationsRequest();
        set({
          loadingConversations: true,
          loadingMoreConversations: false,
          conversationsError: null,
        });

        try {
          const response = await aiApi.getConversations(
            { page: 1, limit: CONVERSATIONS_PAGE_SIZE },
            getToken(),
            controller.signal,
          );

          releaseConversationsController(controller);

          if (controller.signal.aborted || requestId !== conversationsRequestId) {
            return;
          }

          const previousConversations = get().conversations ?? [];
          set({
            ...parseConversationsResponse(response, 1, previousConversations),
            loadingConversations: false,
            loadingMoreConversations: false,
            conversationsError: null,
          });
        } catch (error) {
          releaseConversationsController(controller);

          if (isAbortError(error, controller.signal)) {
            if (requestId === conversationsRequestId) {
              set({
                loadingConversations: false,
                loadingMoreConversations: false,
              });
            }
            return;
          }

          if (requestId !== conversationsRequestId) return;

          if (error instanceof ApiError && error.status === 404) {
            set({
              loadingConversations: false,
              loadingMoreConversations: false,
              conversationsError: null,
            });
            return;
          }

          set((current) => ({
            loadingConversations: false,
            loadingMoreConversations: false,
            conversationsError:
              silent && (current.conversations?.length ?? 0) > 0
                ? null
                : getConversationsErrorMessage(
                    error,
                    'Failed to load recent chats.',
                  ),
          }));
        }
      },

      loadConversationsPage: async (page) => {
        const state = get();
        if (state.loadingConversations || state.loadingMoreConversations) return;

        const requestedPage = Math.max(Math.floor(Number(page) || 1), 1);
        const { controller, requestId } = beginConversationsRequest();
        set({ loadingMoreConversations: true, conversationsError: null });

        try {
          const response = await aiApi.getConversations(
            { page: requestedPage, limit: CONVERSATIONS_PAGE_SIZE },
            getToken(),
            controller.signal,
          );

          releaseConversationsController(controller);

          if (controller.signal.aborted || requestId !== conversationsRequestId) {
            return;
          }

          const previousConversations = get().conversations ?? [];
          const parsed = parseConversationsResponse(
            response,
            requestedPage,
            previousConversations,
          );
          set({
            ...parsed,
            loadingMoreConversations: false,
            conversationsError: null,
          });

          if (
            parsed.conversations.length === 0 &&
            requestedPage > parsed.conversationTotalPages
          ) {
            set({ loadingMoreConversations: false });
            await get().loadConversationsPage(parsed.conversationTotalPages);
          }
        } catch (error) {
          releaseConversationsController(controller);

          if (isAbortError(error, controller.signal)) {
            if (requestId === conversationsRequestId) {
              set({ loadingMoreConversations: false });
            }
            return;
          }

          if (requestId !== conversationsRequestId) return;
          set({
            loadingMoreConversations: false,
            conversationsError: getConversationsErrorMessage(
              error,
              'Failed to load recent chats.',
            ),
          });
        }
      },

      loadNextConversationsPage: async () => {
        const { conversationPage, conversationTotalPages } = get();
        if (conversationPage >= conversationTotalPages) return;
        await get().loadConversationsPage(conversationPage + 1);
      },

      loadPreviousConversationsPage: async () => {
        const { conversationPage } = get();
        if (conversationPage <= 1) return;
        await get().loadConversationsPage(conversationPage - 1);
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

        const controller = beginDeleteRequest();
        set({ deletingConversationId: threadId, conversationsError: null });

        try {
          await aiApi.deleteConversation(
            threadId,
            getToken(),
            controller.signal,
          );
          releaseDeleteController(controller);

          if (controller.signal.aborted) return false;

          const current = get();
          const wasActive = current.threadId === threadId;
          const remaining = (current.conversations ?? []).filter(
            (conversation) => conversation.threadId !== threadId,
          );
          const currentPage = current.conversationPage ?? 1;
          const nextPage =
            remaining.length === 0 && currentPage > 1
              ? currentPage - 1
              : currentPage;

          if (wasActive) {
            cancelChatRequest();
            cancelHistoryRequest();
          }
          cancelConversationsRequest();

          set({
            ...(wasActive ? activeInitialState : {}),
            conversations: remaining,
            loadingConversations: false,
            loadingMoreConversations: false,
            deletingConversationId: null,
            conversationsError: null,
          });

          void get().loadConversationsPage(nextPage);
          return true;
        } catch (error) {
          releaseDeleteController(controller);

          if (isAbortError(error, controller.signal)) {
            if (get().deletingConversationId === threadId) {
              set({ deletingConversationId: null });
            }
            return false;
          }

          set({
            deletingConversationId: null,
            conversationsError: getConversationsErrorMessage(
              error,
              'Failed to delete chat.',
            ),
          });
          throw error;
        }
      },

      openConversation: async (threadId) => {
        const state = get();
        if (state.threadId === threadId && state.messages.length > 0) {
          if (state.error || state.switchingThreadId) {
            set({ error: null, switchingThreadId: null });
          }
          return;
        }

        cancelChatRequest();
        const { controller, requestId } = beginHistoryRequest();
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
            controller.signal,
          );

          releaseHistoryController(controller);

          if (controller.signal.aborted || requestId !== historyRequestId) {
            return;
          }

          // Backend returns { threadId, title, messages: [...] }
          // Frontend expects { data: AiMessage[], nextCursor, hasMore }
          const rawMessages = Array.isArray(response)
            ? response
            : response.messages ?? response.data ?? [];
          const messages = rawMessages.map(normalizeMessage);
          const latestAssistant = [...(messages ?? [])]
            .reverse()
            .find((message) => message.role === 'ASSISTANT');

          set({
            messages,
            nextCursor: response.nextCursor ?? null,
            hasMoreHistory: response.hasMore ?? false,
            awaitingClarification: Boolean(latestAssistant?.awaitingClarification),
            loadingHistory: false,
            switchingThreadId: null,
            error: null,
          });
        } catch (error) {
          releaseHistoryController(controller);

          if (isAbortError(error, controller.signal)) {
            if (requestId === historyRequestId) {
              set({ loadingHistory: false, switchingThreadId: null });
            }
            return;
          }

          if (requestId !== historyRequestId) return;

          if (error instanceof ApiError && error.status === 404) {
            if ((get().messages?.length ?? 0) === 0) {
              set((current) => ({
                ...activeInitialState,
                error: 'Conversation not found. Start a new chat to continue.',
                conversations: (current.conversations ?? []).filter(
                  (conversation) => conversation.threadId !== threadId,
                ),
              }));
            } else {
              set({
                loadingHistory: false,
                switchingThreadId: null,
              });
            }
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
        cancelChatRequest();
        cancelHistoryRequest();
        set({ ...activeInitialState, conversations: get().conversations });
      },

      reset: () => {
        cancelChatRequest();
        cancelHistoryRequest();
        cancelConversationsRequest();
        cancelDeleteRequest();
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
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<AiState> | undefined;
        return {
          ...currentState,
          threadId: persisted?.threadId ?? currentState.threadId,
          conversations: currentState.conversations ?? [],
          messages: currentState.messages ?? [],
          conversationPage: currentState.conversationPage ?? 1,
        };
      },
    },
  ),
);
