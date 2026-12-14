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

import { ProjectsService } from './projects.service.js';
import { JwtGuard } from '../auth/guards/jwt.guard.js';

import { CreateProjectDto } from './dto/create-project.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ProjectQueryDto } from './dto/project-query.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
  };
}

@Controller('projects')
@UseGuards(JwtGuard)
export class UserProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get('shared')
  public async getSharedWithMeProjects(
    @Req() request: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.projectsService.getSharedWithMeProjects(request.user.sub, {
      page: page !== undefined ? Number(page) : undefined,
      limit: limit !== undefined ? Number(limit) : undefined,
    });
  }

  @Get('personal-collaborators')
  public async getPersonalCollaborators(
    @Req() request: AuthenticatedRequest,
    @Query('search') search?: string,
  ) {
    return this.projectsService.getPersonalCollaborators(
      request.user.sub,
      search,
    );
  }
}

@Controller('organizations/:organizationId/projects')
@UseGuards(JwtGuard)
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  // Create Project
  @Post()
  public async createProject(
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
    @Body() dto: CreateProjectDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectsService.createProject(
      organizationId,
      request.user.sub,
      dto,
    );
  }

  // Get Organization Projects
  @Get()
  public async getOrganizationProjects(
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
    @Query() query: ProjectQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectsService.getOrganizationProjects(
      organizationId,
      request.user.sub,
      query,
    );
  }

  @Get(':projectId')
  public async getProjectById(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectsService.getProjectById(projectId, request.user.sub);
  }

  @Patch(':projectId')
  public async updateProject(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: UpdateProjectDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectsService.updateProject(projectId, request.user.sub, dto);
  }

  @Delete(':projectId')
  public async deleteProject(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectsService.deleteProject(projectId, request.user.sub);
  }
}
