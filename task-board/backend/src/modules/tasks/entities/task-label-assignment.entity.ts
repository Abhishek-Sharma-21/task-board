import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  Column,
} from 'typeorm';

import { Task } from './task.entity.js';
import { TaskLabel } from './task-label.entity.js';
import type { Relation } from 'typeorm';

@Entity({ name: 'task_label_assignments' })
@Unique(['taskId', 'labelId'])
export class TaskLabelAssignment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  taskId: string;

  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'taskId' })
  task: Relation<Task>;

  @Column({ type: 'uuid' })
  labelId: string;

  @ManyToOne(() => TaskLabel, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'labelId' })
  label: Relation<TaskLabel>;

  @CreateDateColumn()
  createdAt: Date;
}
