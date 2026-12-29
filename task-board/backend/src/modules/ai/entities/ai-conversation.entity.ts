import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import type { Relation } from 'typeorm';

import { UserEntity } from '../../user/entities/user.entity.js';
import { AiMessage } from './ai-message.entity.js';

@Entity({ name: 'ai_conversations' })
@Index('IDX_ai_conversations_user_created', ['userId', 'createdAt'])
export class AiConversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => UserEntity, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'userId' })
  user: Relation<UserEntity>;
  @Column({ type: 'varchar', length: 200, default: 'New conversation' })
  title: string;

  @OneToMany(() => AiMessage, (message) => message.conversation, {
    cascade: false,
  })
  messages: Relation<AiMessage[]>;
  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
