import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';

import type { Request } from 'express';

import { ProjectMembersService } from './project-members.service.js';

import { JwtGuard } from '../auth/guards/jwt.guard.js';
import { AddProjectMemberDto } from './dtos/add-project-member.dto.js';
import { ProjectMemberQueryDto } from './dtos/project-member-query.dto.js';
import { UpdateProjectMemberRoleDto } from './dtos/update-project-member-role.dto.js';
import { ProjectPermissionsDto } from './dtos/project-permissions.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
  };
}

@Controller('projects/:projectId/members')
@UseGuards(JwtGuard)
export class ProjectMembersController {
  constructor(private readonly projectMembersService: ProjectMembersService) {}

  // Add project member
  @Post()
  addProjectMember(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: AddProjectMemberDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectMembersService.addProjectMember(
      projectId,
      request.user.sub,
      dto,
    );
  }

  // Get project members
  @Get()
  getProjectMembers(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: ProjectMemberQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectMembersService.getProjectMembers(
      projectId,
      request.user.sub,
      query,
    );
  }

  // Update member role
  @Patch(':userId/role')
  updateMemberRole(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateProjectMemberRoleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectMembersService.updateMemberRole(
      projectId,
      userId,
      request.user.sub,
      dto,
    );
  }

  @Patch(':userId/permissions')
  updateMemberPermissions(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: ProjectPermissionsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectMembersService.updateMemberPermissions(
      projectId,
      userId,
      request.user.sub,
      dto,
    );
  }

  // Remove project member
  @Delete(':userId')
  removeProjectMember(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectMembersService.removeProjectMember(
      projectId,
      userId,
      request.user.sub,
    );
  }
}
