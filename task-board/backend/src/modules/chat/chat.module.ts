import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { ProjectFilesModule } from '../project-files/project-files.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { ProjectMessage } from './entities/project-message.entity.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { OrganizationMember } from '../organizations/entities/organization-member.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProjectMessage,
      ProjectMember,
      OrganizationMember,
      UserEntity,
    ]),
    ProjectsModule,
    AuthModule,
    ProjectFilesModule,
  ],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
