import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { Project } from '../../projects/entities/project.entity.js';
import { UserEntity } from '../../user/entities/user.entity.js';
import { ProjectMessage } from '../../chat/entities/project-message.entity.js';

@Entity({ name: 'project_files' })
export class ProjectFile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Relation<Project>;

  @Column({ type: 'uuid' })
  uploadedById: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'uploadedById' })
  uploadedBy: Relation<UserEntity>;

  @Column({ type: 'uuid', nullable: true })
  messageId: string | null;

  @ManyToOne(() => ProjectMessage, (message) => message.attachments, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'messageId' })
  message: Relation<ProjectMessage> | null;

  @Column({ type: 'varchar', length: 255 })
  originalName: string;

  @Column({ type: 'varchar', length: 255 })
  storedName: string;

  @Column({ type: 'varchar', length: 160 })
  mimeType: string;

  @Column({ type: 'integer' })
  sizeBytes: number;

  @CreateDateColumn()
  createdAt: Date;
}
