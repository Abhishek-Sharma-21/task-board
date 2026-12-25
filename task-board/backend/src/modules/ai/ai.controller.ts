import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import type { Request } from 'express';

import { JwtGuard } from '../auth/guards/jwt.guard.js';
import { TaskAgentService } from './agents/task-agent/task-agent.service.js';
import { TaskInformationQueryDto } from './dtos/task-information-query.dto.js';
import { RecordStaticPromptDto } from './dtos/record-static-prompt.dto.js';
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
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async query(
    @Req() request: AuthenticatedRequest,
    @Body() dto: TaskInformationQueryDto,
  ) {
    if (dto.threadId) {
      return this.aiService.withConversationLock(dto.threadId, () =>
        this.executeQuery(request, dto),
      );
    }

    return this.executeQuery(request, dto);
  }

  private async executeQuery(
    request: AuthenticatedRequest,
    dto: TaskInformationQueryDto,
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

    const conversationContext = await this.aiService.getConversationContext(
      request.user.sub,
      conversation.threadId,
    );

    const state = isAwaitingClarification
      ? await this.taskAgentService.resumeChat(
          conversation.threadId,
          dto.message,
          conversationContext,
        )
      : await this.taskAgentService.invoke(
          request.user.sub,
          dto.message,
          conversation.threadId,
          {
            organizationId: conversation.organizationId ?? undefined,
            projectId: conversation.projectId ?? undefined,
          },
          conversationContext,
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
        createdProject: awaitingClarification
          ? undefined
          : (state.createdProject ?? undefined),
        awaitingClarification,
      },
    );

    return {
      ...state,
      threadId: conversation.threadId,
      awaitingClarification,
    };
  }

  @Post('static')
  @Throttle({ default: { ttl: 60000, limit: 60 } })
  async recordStaticPrompt(
    @Req() request: AuthenticatedRequest,
    @Body() dto: RecordStaticPromptDto,
  ) {
    if (dto.threadId) {
      return this.aiService.withConversationLock(dto.threadId, () =>
        this.aiService.saveStaticInteraction(request.user.sub, dto),
      );
    }

    return this.aiService.saveStaticInteraction(request.user.sub, dto);
  }

  @Get('conversations')
  @Throttle({ default: { ttl: 60000, limit: 60 } })
  async listConversations(
    @Req() request: AuthenticatedRequest,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.aiService.listConversations(request.user.sub, cursor, limit);
  }

  @Get('conversations/:threadId/messages')
  @Throttle({ default: { ttl: 60000, limit: 60 } })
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

  @Delete('conversations/:threadId')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  async deleteConversation(
    @Req() request: AuthenticatedRequest,
    @Param('threadId', new ParseUUIDPipe()) threadId: string,
  ) {
    return this.aiService.deleteConversation(request.user.sub, threadId);
  }
}
