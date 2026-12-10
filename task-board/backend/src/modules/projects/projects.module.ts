import { Module } from '@nestjs/common';
import { ProjectsController, UserProjectsController } from './projects.controller.js';
import { ProjectsService } from './projects.service.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { OrganizationMember } from '../organizations/entities/organization-member.entity.js';
import { ProjectAccessService } from './project-access.service.js';
import { ProjectMilestone } from './entities/project-milestone.entity.js';
import { ProjectGoal } from './entities/project-goal.entity.js';
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';
import { Board } from '../boards/entities/board.entity.js';
import { BoardColumn } from '../boards/entities/board-column.entity.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Project,
      ProjectMember,
      ProjectGoal,
      ProjectMilestone,
      Organization,
      OrganizationMember,
      Board,
      BoardColumn,
    ]),
    AuthModule,
  ],
  controllers: [ProjectsController, UserProjectsController],
  providers: [ProjectsService, ProjectAccessService],
  exports: [ProjectsService, ProjectAccessService],
})
export class ProjectsModule {}
