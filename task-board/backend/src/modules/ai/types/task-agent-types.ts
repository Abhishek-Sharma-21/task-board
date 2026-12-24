import type { AiStaticResponseMetadata } from '../entities/ai-message.entity.js';

export type TaskAgentWorkspace = 'ALL' | 'PERSONAL' | 'ORGANIZATION';

export type TaskAgentPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface AiConversationHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiStructuredContextMessage {
  createdAt: string;
  content: string;
  staticResponse?: AiStaticResponseMetadata;
  result?: Array<Record<string, unknown>>;
}

export interface AiConversationContext {
  history: AiConversationHistoryMessage[];
  structuredContext: AiStructuredContextMessage[];
}

export type TaskAgentStatus =
  'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CUSTOM';

export type TaskAgentDateFilter =
  | 'TODAY'
  | 'TOMORROW'
  | 'OVERDUE'
  | `${number}-${number}-${number}`;

export interface TaskAgentFilter {
  workspaceType?: TaskAgentWorkspace;
  search?: string;
  priority?: TaskAgentPriority;
  status?: TaskAgentStatus;
}
