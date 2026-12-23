import type { BoardColumnType } from '../../boards/types/board.types';
import type { TaskPriority } from '../../tasks/types/task.types';

export type AiMessageRole = 'USER' | 'ASSISTANT';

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

export interface AiQueryRequest {
  message: string;
  threadId?: string;
  organizationId?: string;
  projectId?: string;
}

export interface AiQueryResponse {
  threadId: string;
  aiResponse: string;
  awaitingClarification: boolean;
  result?: AiTaskResult[];
  shouldContinue?: boolean;
  aiCallAttempt?: number;
}

export interface AiMessage {
  id: string;
  role: AiMessageRole;
  content: string;
  createdAt: string;
  result?: AiTaskResult[];
  awaitingClarification?: boolean;
}

export interface AiMessagesResponse {
  threadId: string;
  endedAt: string | null;
  data: AiMessage[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface AiConversationSummary {
  threadId: string;
  title: string;
  preview: string;
  lastActiveAt: string;
  endedAt: string | null;
  createdAt: string;
}

export interface AiConversationsResponse {
  data: AiConversationSummary[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface AiEndConversationResponse {
  threadId: string;
  endedAt: string;
}
