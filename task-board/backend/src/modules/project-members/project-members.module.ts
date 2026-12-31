import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ProjectMembersController } from './project-members.controller.js';
import { ProjectMembersService } from './project-members.service.js';

import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { OrganizationMember } from '../organizations/entities/organization-member.entity.js';
import { ProjectAccessService } from '../projects/project-access.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { AuthModule } from '../auth/auth.module.js';
import { EmailModule } from '../../email/email.module.js';
import { ProjectInvitation } from './entities/project-invitation.entity.js';
import { ProjectInvitationsController } from './project-invitations.controller.js';
import { ProjectInvitationsService } from './project-invitations.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProjectMember,
      ProjectInvitation,
      Project,
      Organization,
      OrganizationMember,
      UserEntity,
    ]),
    AuthModule,
    EmailModule,
  ],
  controllers: [ProjectMembersController, ProjectInvitationsController],
  providers: [
    ProjectMembersService,
    ProjectInvitationsService,
    ProjectAccessService,
  ],
  exports: [ProjectMembersService],
})
export class ProjectMembersModule {}
