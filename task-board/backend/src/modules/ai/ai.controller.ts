import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';

import type { Request, Response } from 'express';

import { AiService } from './ai.service.js';
import { RecordStaticPromptDto } from './dtos/record-static-prompt.dto.js';
import { JwtGuard } from '../auth/guards/jwt.guard.js';

@Controller('ai')
@UseGuards(JwtGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('query')
  async query(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body('message') message: string,
    @Body('threadId') threadId?: string,
  ) {
    const userId = (
      req as Request & {
        user: { sub: string };
      }
    ).user.sub;

    const abortController = new AbortController();

    const handleDisconnect = () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    };

    res.once('close', handleDisconnect);

    try {
      return await this.aiService.query(
        userId,
        message,
        threadId,
        abortController.signal,
      );
    } finally {
      res.off('close', handleDisconnect);
    }
  }

  @Post('static')
  async recordStaticPrompt(
    @Req() req: Request,
    @Body() dto: RecordStaticPromptDto,
  ) {
    const userId = (
      req as Request & {
        user: { sub: string };
      }
    ).user.sub;

    return this.aiService.saveStaticInteraction(userId, dto);
  }

  @Get('conversations')
  async getRecentConversations(
    @Req() req: Request,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const userId = (req as any).user.sub;
    return this.aiService.getRecentConversations(
      userId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 10,
    );
  }

  @Get('conversations/:threadId/messages')
  async getConversationMessages(
    @Req() req: Request,
    @Param('threadId') threadId: string,
  ) {
    const userId = (
      req as Request & {
        user: { sub: string };
      }
    ).user.sub;

    return this.aiService.getConversationMessages(userId, threadId);
  }
  @Delete('conversations/:threadId')
  async deleteConversation(
    @Req() req: Request,
    @Param('threadId') threadId: string,
  ) {
    const userId = (req as any).user.sub;

    return this.aiService.deleteConversation(userId, threadId);
  }
}
