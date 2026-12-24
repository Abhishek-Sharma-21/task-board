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

import { OrganizationsService } from './organizations.service.js';
import { CreateOrganizationDto } from './dto/create-organization.dto.js';
import { JwtGuard } from '../auth/guards/jwt.guard.js';
import { GetOrganizationsQueryDto } from './dto/organization-query.dto.js';
import { UpdateOrganizationDto } from './dto/update-organization.dto.js';
import { GetOrganizationMembersQueryDto } from './dto/get-organization-member.dto.js';
import { AddOrganizationMemberDto } from './dto/add-organization-member.dto.js';
import { UpdateOrganizationMemberRoleDto } from './dto/update-organization-member.dto.js';
import { TransferOrganizationOwnershipDto } from './dto/transfer-organization-ownership.dto.js';
import { SendOrganizationInvitationDto } from './dto/send-organization-invitation.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
  };
}

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post()
  @UseGuards(JwtGuard)
  public async createOrganization(
    @Body() dto: CreateOrganizationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user.sub;

    return this.organizationsService.createOrganization(dto, userId);
  }

  @Get()
  @UseGuards(JwtGuard)
  public async getUserOrganizations(
    @Req() request: AuthenticatedRequest,
    @Query() query: GetOrganizationsQueryDto,
  ) {
    const userId = request.user.sub;

    return this.organizationsService.getUserOrganizations(userId, query);
  }

  @Get('workspaces')
  @UseGuards(JwtGuard)
  public async getWorkspaces(@Req() request: AuthenticatedRequest) {
    return this.organizationsService.getWorkspaces(request.user.sub);
  }

  @Get('personal')
  @UseGuards(JwtGuard)
  public async getPersonalWorkspace(@Req() request: AuthenticatedRequest) {
    return this.organizationsService.ensurePersonalWorkspace(request.user.sub);
  }

  @Patch(':id')
  @UseGuards(JwtGuard)
  public async updateOrganization(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Body() dto: UpdateOrganizationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.updateOrganization(
      organizationId,
      request.user.sub,
      dto,
    );
  }

  @Delete(':id')
  @UseGuards(JwtGuard)
  public async deleteOrganization(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.deleteOrganization(
      organizationId,
      request.user.sub,
    );
  }

  @Get(':id')
  @UseGuards(JwtGuard)
  public async getOrganizationDetails(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.getOrganizationDetails(
      organizationId,
      request.user.sub,
    );
  }

  @Get(':id/members')
  @UseGuards(JwtGuard)
  public async getOrganizationMembers(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: GetOrganizationMembersQueryDto,
  ) {
    return this.organizationsService.getOrganizationMembers(
      organizationId,
      request.user.sub,
      query,
    );
  }

  // @Post(':id/members')
  // @UseGuards(JwtGuard)
  // public async addOrganizationMember(
  //   @Param('id') organizationId: string,
  //   @Body() dto: AddOrganizationMemberDto,
  //   @Req() request: AuthenticatedRequest,
  // ) {
  //   return this.organizationsService.addOrganizationMember(
  //     organizationId,
  //     request.user.sub,
  //     dto,
  //   );
  // }

  @Patch(':id/members/:memberId')
  @UseGuards(JwtGuard)
  public async updateOrganizationMemberRole(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateOrganizationMemberRoleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.updateOrganizationMemberRole(
      organizationId,
      memberId,
      request.user.sub,
      dto,
    );
  }

  @Delete(':id/members/:memberId')
  @UseGuards(JwtGuard)
  public async removeOrganizationMember(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.removeOrganizationMember(
      organizationId,
      memberId,
      request.user.sub,
    );
  }

  @Delete(':id/leave')
  @UseGuards(JwtGuard)
  public async leaveOrganization(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.leaveOrganization(
      organizationId,
      request.user.sub,
    );
  }

  @Patch(':id/transfer-ownership')
  @UseGuards(JwtGuard)
  public async transferOrganizationOwnership(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Body() dto: TransferOrganizationOwnershipDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.transferOrganizationOwnership(
      organizationId,
      request.user.sub,
      dto,
    );
  }

  @Post(':id/invitations')
  @UseGuards(JwtGuard)
  public async sendInvitation(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Body() dto: SendOrganizationInvitationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.sendInvitation(
      organizationId,
      request.user.sub,
      dto,
    );
  }

  @Get('invitations/received')
  @UseGuards(JwtGuard)
  public async getReceivedInvitations(@Req() request: AuthenticatedRequest) {
    return this.organizationsService.getReceivedInvitations(request.user.sub);
  }

  @Post('invitations/:invitationId/accept')
  @UseGuards(JwtGuard)
  public async acceptInvitation(
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.acceptInvitation(
      invitationId,
      request.user.sub,
    );
  }

  @Post('invitations/:invitationId/reject')
  @UseGuards(JwtGuard)
  public async rejectInvitation(
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.rejectInvitation(
      invitationId,
      request.user.sub,
    );
  }

  @Get(':id/invitations')
  @UseGuards(JwtGuard)
  public async getSentInvitations(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.getSentInvitations(
      organizationId,
      request.user.sub,
    );
  }

  @Delete(':id/invitations/:invitationId')
  @UseGuards(JwtGuard)
  public async cancelInvitation(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.cancelInvitation(
      organizationId,
      invitationId,
      request.user.sub,
    );
  }
}
