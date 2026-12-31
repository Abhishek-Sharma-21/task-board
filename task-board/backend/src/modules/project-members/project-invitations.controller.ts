import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/guards/jwt.guard.js';
import { RespondProjectInvitationDto } from './dtos/respond-project-invitation.dto.js';
import { SendProjectInvitationDto } from './dtos/send-project-invitation.dto.js';
import { ProjectInvitationsService } from './project-invitations.service.js';

interface AuthenticatedRequest extends Request {
  user: { sub: string };
}

@Controller('projects')
@UseGuards(JwtGuard)
export class ProjectInvitationsController {
  constructor(
    private readonly projectInvitationsService: ProjectInvitationsService,
  ) {}

  @Post(':projectId/invitations')
  sendInvitation(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: SendProjectInvitationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectInvitationsService.sendInvitation(
      projectId,
      request.user.sub,
      dto,
    );
  }

  @Get(':projectId/invitations')
  getSentInvitations(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectInvitationsService.getSentInvitations(
      projectId,
      request.user.sub,
    );
  }

  @Delete(':projectId/invitations/:invitationId')
  cancelInvitation(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectInvitationsService.cancelInvitation(
      projectId,
      invitationId,
      request.user.sub,
    );
  }

  @Get('invitations/received')
  getReceivedInvitations(@Req() request: AuthenticatedRequest) {
    return this.projectInvitationsService.getReceivedInvitations(
      request.user.sub,
    );
  }

  @Get('invitations/sent')
  getMySentInvitations(@Req() request: AuthenticatedRequest) {
    return this.projectInvitationsService.getSentInvitationsByUser(
      request.user.sub,
    );
  }

  @Post('invitations/:invitationId/accept')
  acceptInvitation(
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Body() dto: RespondProjectInvitationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectInvitationsService.respondToInvitation(
      invitationId,
      request.user.sub,
      dto.token,
      true,
    );
  }

  @Post('invitations/:invitationId/reject')
  rejectInvitation(
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Body() dto: RespondProjectInvitationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectInvitationsService.respondToInvitation(
      invitationId,
      request.user.sub,
      dto.token,
      false,
    );
  }
}
