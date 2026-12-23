import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { Request } from 'express';

import { JwtGuard } from '../auth/guards/jwt.guard.js';
import { TaskAgentService } from './agents/task-agent/task-agent.service.js';
import { TaskInformationQueryDto } from './dtos/task-information-query.dto.js';
import { AiService } from './ai.service.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
  };
}

@Controller('ai')
@UseGuards(JwtGuard)
export class AiController {
  constructor(
    private readonly taskAgentService: TaskAgentService,
    private readonly aiService: AiService,
  ) {}

  @Post('query')
  async query(
    @Req() request: AuthenticatedRequest,
    @Body() dto: TaskInformationQueryDto,
  ) {
    const conversation = await this.aiService.getOrCreateConversation(
      request.user.sub,
      dto.threadId,
      {
        organizationId: dto.organizationId,
        projectId: dto.projectId,
      },
    );

    const isAwaitingClarification =
      await this.taskAgentService.isAwaitingClarification(
        conversation.threadId,
      );

    const state = isAwaitingClarification
      ? await this.taskAgentService.resumeChat(
          conversation.threadId,
          dto.message,
        )
      : await this.taskAgentService.invoke(
          request.user.sub,
          dto.message,
          conversation.threadId,
          {
            organizationId: conversation.organizationId ?? undefined,
            projectId: conversation.projectId ?? undefined,
          },
        );

    const awaitingClarification =
      await this.taskAgentService.isAwaitingClarification(
        conversation.threadId,
      );

    await this.aiService.saveMessages(
      conversation.id,
      dto.message,
      state.aiResponse,
      {
        result: awaitingClarification
          ? []
          : Array.isArray(state.result)
            ? state.result
            : [],
        awaitingClarification,
      },
    );

    return {
      ...state,
      threadId: conversation.threadId,
      awaitingClarification,
    };
  }

  @Get('conversations')
  async listConversations(
    @Req() request: AuthenticatedRequest,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.aiService.listConversations(
      request.user.sub,
      cursor,
      limit,
    );
  }

  @Get('conversations/:threadId/messages')
  async getMessages(
    @Req() request: AuthenticatedRequest,
    @Param('threadId', new ParseUUIDPipe()) threadId: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.aiService.getMessages(
      request.user.sub,
      threadId,
      cursor,
      limit,
    );
  }

  @Post('conversations/:threadId/end')
  async endConversation(
    @Req() request: AuthenticatedRequest,
    @Param('threadId', new ParseUUIDPipe()) threadId: string,
  ) {
    return this.aiService.endConversation(request.user.sub, threadId);
  }
}
