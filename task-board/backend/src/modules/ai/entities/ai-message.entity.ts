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

export interface AiMessageMetadata {
  result?: Array<Record<string, unknown>>;
  awaitingClarification?: boolean;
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
