import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { AiController } from './ai.controller.js';
import { TaskAgentService } from './agents/task-agent/task-agent.service.js';
import { AiConversation } from './entities/ai-conversation.entity.js';
import { AiMessage } from './entities/ai-message.entity.js';
import { AiService } from './ai.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([AiConversation, AiMessage]),
    AuthModule,
    TasksModule,
    ProjectsModule,
    OrganizationsModule,
  ],
  controllers: [AiController],
  providers: [AiService, TaskAgentService],
  exports: [AiService, TaskAgentService],
})
export class AiModule {}
