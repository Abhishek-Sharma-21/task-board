import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Organization } from '../../organizations/entities/organization.entity.js';
import { Project } from '../../projects/entities/project.entity.js';
import { UserEntity } from '../../user/entities/user.entity.js';
import { AiMessage } from './ai-message.entity.js';
import type { Relation } from 'typeorm';

@Entity({ name: 'ai_conversations' })
@Index('IDX_ai_conversations_user_last_active', ['userId', 'lastActiveAt'])
@Index('IDX_ai_conversations_user_ended', ['userId', 'endedAt'], {
  where: '"endedAt" IS NOT NULL',
})
@Index('IDX_ai_conversations_active_last_active', ['lastActiveAt'], {
  where: '"endedAt" IS NULL',
})
@Index('IDX_ai_conversations_ended_cleanup', ['endedAt'], {
  where: '"endedAt" IS NOT NULL',
})
export class AiConversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<UserEntity>;

  @Column({ type: 'varchar', length: 150, nullable: true, default: null })
  title: string | null;

  @Column({ type: 'varchar', length: 64, unique: true })
  threadId: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  lastActiveAt: Date;

  @Column({ type: 'timestamp', nullable: true, default: null })
  endedAt: Date | null;

  @Column({ type: 'uuid', nullable: true, default: null })
  organizationId: string | null;

  @ManyToOne(() => Organization, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'organizationId' })
  organization: Relation<Organization> | null;

  @Column({ type: 'uuid', nullable: true, default: null })
  projectId: string | null;

  @ManyToOne(() => Project, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'projectId' })
  project: Relation<Project> | null;

  @OneToMany(() => AiMessage, (message) => message.conversation)
  messages: Relation<AiMessage[]>;

  @CreateDateColumn()
  createdAt: Date;
}
