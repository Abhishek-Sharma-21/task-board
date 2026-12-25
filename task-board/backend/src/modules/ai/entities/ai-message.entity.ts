import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { AiConversation } from './ai-conversation.entity.js';
import type { Relation } from 'typeorm';

export enum AiMessageRole {
  USER = 'USER',
  ASSISTANT = 'ASSISTANT',
}

export enum AiStaticPromptType {
  SHOW_MY_TASKS = 'SHOW_MY_TASKS',
  SHOW_MY_PROJECTS = 'SHOW_MY_PROJECTS',
  SHOW_TODAYS_TASKS = 'SHOW_TODAYS_TASKS',
  SHOW_TASK_SUMMARY = 'SHOW_TASK_SUMMARY',
}

export interface AiStaticResponseMetadata {
  source: 'STATIC_API';
  promptType: AiStaticPromptType;
  endpoint: string;
  items?: Array<Record<string, unknown>>;
  summary?: Record<string, number>;
  total?: number;
}

export interface AiMessageMetadata {
  result?: Array<Record<string, unknown>>;
  createdProject?: {
    projectId: string;
    organizationId: string;
    name: string;
    workspaceType: string;
  };
  awaitingClarification?: boolean;
  staticResponse?: AiStaticResponseMetadata;
}

@Entity({ name: 'ai_messages' })
@Index('IDX_ai_messages_conversation_created', [
  'conversationId',
  'createdAt',
  'id',
])
export class AiMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  conversationId: string;

  @ManyToOne(() => AiConversation, (conversation) => conversation.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversationId' })
  conversation: Relation<AiConversation>;

  @Column({ type: 'enum', enum: AiMessageRole })
  role: AiMessageRole;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'boolean', default: true })
  isVisible: boolean;

  @Column({ type: 'jsonb', nullable: true, default: null })
  metadata: AiMessageMetadata | null;

  @CreateDateColumn()
  createdAt: Date;
}
