import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Task } from './entities/task.entity.js';
import { TaskAssignee } from './entities/task-assignee.entity.js';
import { TaskDependency } from './entities/task-dependency.entity.js';
import { TaskLabel } from './entities/task-label.entity.js';
import { TaskLabelAssignment } from './entities/task-label-assignment.entity.js';

import {
  ProjectBoardWorkspaceController,
  TasksController,
  UserTasksController,
} from './tasks.controller.js';
import { TasksService } from './tasks.service.js';

import { BoardsModule } from '../boards/boards.module.js';
import { BoardColumn } from '../boards/entities/board-column.entity.js';
import { Board } from '../boards/entities/board.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { OrganizationMember } from '../organizations/entities/organization-member.entity.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { ProjectAccessService } from '../projects/project-access.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Task,
      TaskAssignee,
      TaskDependency,
      TaskLabel,
      TaskLabelAssignment,
      BoardColumn,
      Board,
      Project,
      Organization,
      OrganizationMember,
      ProjectMember,
      UserEntity,
    ]),
    AuthModule,
    BoardsModule,
  ],
  controllers: [
    TasksController,
    UserTasksController,
    ProjectBoardWorkspaceController,
  ],
  providers: [TasksService, ProjectAccessService],
  exports: [TypeOrmModule, TasksService],
})
export class TasksModule {}
