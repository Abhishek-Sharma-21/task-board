import type { BoardColumnType } from '../../boards/types/board.types';
import type { TaskPriority } from '../../tasks/types/task.types';

export type AiMessageRole = 'USER' | 'ASSISTANT';

export type AiStaticPromptType =
  | 'SHOW_MY_TASKS'
  | 'SHOW_MY_PROJECTS'
  | 'SHOW_TODAYS_TASKS'
  | 'SHOW_TASK_SUMMARY';

export const STATIC_PROMPT_LABELS: Record<AiStaticPromptType, string> = {
  SHOW_MY_TASKS: 'Show my tasks',
  SHOW_MY_PROJECTS: 'Show my projects',
  SHOW_TODAYS_TASKS: "Show today's tasks",
  SHOW_TASK_SUMMARY: 'Show task summary',
};

export interface AiTaskResult {
  taskId: string;
  taskName: string;
  projectName: string | null;
  projectId?: string | null;
  boardId?: string | null;
  organizationId?: string | null;
  organizationName: string | null;
  workspaceType?: string | null;
  priority: TaskPriority | null;
  status: BoardColumnType | null;
  dueDate: string | null;
}

export interface AiProjectResult {
  projectId: string;
  projectName: string;
  organizationId: string | null;
  organizationName: string | null;
  workspaceType?: string | null;
  description?: string | null;
  status: string;
  priority: TaskPriority;
  dueDate: string | null;
  boardCount?: number;
  taskCount?: number;
}

export interface AiCreatedProject {
  projectId: string;
  organizationId: string;
  name: string;
  workspaceType: 'PERSONAL' | 'ORGANIZATION';
}

export interface AiStaticResponseMetadata {
  source: 'STATIC_API';
  promptType: AiStaticPromptType;
  endpoint: string;
  items?: Array<Record<string, unknown>>;
  summary?: Record<string, number>;
  total?: number;
}

export interface AiRecordStaticPromptRequest {
  threadId?: string;
  promptType: AiStaticPromptType;
  items?: Array<Record<string, unknown>>;
  summary?: Record<string, number>;
  total?: number;
}

export interface AiQueryRequest {
  message: string;
  threadId?: string;
  organizationId?: string;
  projectId?: string;
}

export interface AiQueryResponse {
  threadId?: string;
  response: string;
  awaitingClarification?: boolean;
  result?: AiTaskResult[];
  createdProject?: AiCreatedProject;
  shouldContinue?: 'TASK_QUERY' | 'CONTEXT_QUERY' | 'GREETING' | 'CLARIFY';
  aiCallAttempt?: number;
}

export interface AiMessage {
  id: string;
  role: AiMessageRole;
  content: string;
  createdAt: string;
  result?: AiTaskResult[];
  createdProject?: AiCreatedProject;
  awaitingClarification?: boolean;
  staticResponse?: AiStaticResponseMetadata;
}

export interface AiRecordStaticPromptResponse {
  threadId: string;
  userMessage: AiMessage;
  assistantMessage: AiMessage;
}

export interface AiMessagesResponse {
  threadId: string;
  data?: AiMessage[];
  messages?: AiMessage[];
  nextCursor: string | null;
  hasMore: boolean;
  // Backend returns { threadId, title, messages: [...] }
  [key: string]: unknown;
}

export interface AiConversationSummary {
  threadId: string;
  title: string;
  preview?: string;
  lastActiveAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AiConversationsPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AiConversationsResponse {
  data: AiConversationSummary[];
  pagination?: AiConversationsPagination;
  // Backend may return just an array (legacy)
  [key: string]: unknown;
}
