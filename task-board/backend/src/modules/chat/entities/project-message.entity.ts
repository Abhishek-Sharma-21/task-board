import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Project } from '../../projects/entities/project.entity.js';
import { UserEntity } from '../../user/entities/user.entity.js';
import { ProjectFile } from '../../project-files/entities/project-file.entity.js';
import type { Relation } from 'typeorm';

@Entity({ name: 'project_messages' })
export class ProjectMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Relation<Project>;

  @Column({ type: 'uuid' })
  senderId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'senderId' })
  sender: Relation<UserEntity>;

  @Column({ type: 'text' })
  body: string;

  @OneToMany(() => ProjectFile, (file) => file.message)
  attachments?: Relation<ProjectFile[]>;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  editedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  deletedAt: Date | null;
}
