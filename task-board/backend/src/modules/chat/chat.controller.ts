import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { Request } from 'express';

import { JwtGuard } from '../auth/guards/jwt.guard.js';
import { ChatService } from './chat.service.js';
import { EditProjectMessageDto } from './dto/edit-project-message.dto.js';
import { SendProjectMessageDto } from './dto/send-project-message.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
  };
}

@Controller('projects/:projectId/chat')
@UseGuards(JwtGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('messages')
  listMessages(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.chatService.listMessages(
      projectId,
      request.user.sub,
      page ? Number(page) : 1,
      limit ? Number(limit) : 50,
    );
  }

  @Post('messages')
  sendMessage(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: SendProjectMessageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chatService.sendMessage(
      projectId,
      request.user.sub,
      dto.body ?? '',
      dto.fileIds,
    );
  }

  @Patch('messages/:messageId')
  editMessage(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body() dto: EditProjectMessageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chatService.editMessage(
      projectId,
      request.user.sub,
      messageId,
      dto.body,
    );
  }

  @Delete('messages/:messageId')
  deleteMessage(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chatService.deleteMessage(projectId, request.user.sub, messageId);
  }

  @Post('token')
  createRealtimeToken(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chatService.createRealtimeToken(projectId, request.user.sub);
  }
}
