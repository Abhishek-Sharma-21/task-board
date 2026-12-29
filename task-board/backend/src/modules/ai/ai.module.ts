import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { TasksModule } from '../tasks/tasks.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { ProjectsModule } from '../projects/projects.module.js';

import { AiConversation } from './entities/ai-conversation.entity.js';
import { AiMessage } from './entities/ai-message.entity.js';

import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import { AiCleanupService } from './ai-cleanup.service.js';
import { TaskAgentService } from './agents/task-agent/task-agent.service.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([AiConversation, AiMessage]),
    AuthModule,
    TasksModule,
    OrganizationsModule,
    ProjectsModule,
  ],

  controllers: [AiController],

  providers: [AiService, AiCleanupService, TaskAgentService],

  exports: [AiService, TaskAgentService],
})
export class AiModule {}
