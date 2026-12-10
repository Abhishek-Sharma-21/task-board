import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { BoardsController } from './boards.controller.js';
import { BoardsService } from './boards.service.js';
import { Board } from './entities/board.entity.js';
import { BoardColumn } from './entities/board-column.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { OrganizationMember } from '../organizations/entities/organization-member.entity.js';
import { ProjectAccessService } from '../projects/project-access.service.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Board,
      BoardColumn,
      Project,
      ProjectMember,
      Organization,
      OrganizationMember,
    ]),
    AuthModule,
  ],
  controllers: [BoardsController],
  providers: [BoardsService, ProjectAccessService],
  exports: [BoardsService],
})
export class BoardsModule {}
