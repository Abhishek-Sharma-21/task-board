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

import { TaskPriority } from './entities/task.entity.js';
import { BoardColumnType } from '../boards/entities/board-column.entity.js';
import { TasksService } from './tasks.service.js';
import { WorkspaceType } from '../organizations/entities/organization.entity.js';
import { JwtGuard } from '../auth/guards/jwt.guard.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { UpdateTaskDto } from './dto/update-task.dto.js';
import { MoveTaskDto } from './dto/move-task.dto.js';
import { AssignTaskDto } from './dto/assign-task.dto.js';
import { CreateTaskLabelDto } from './dto/create-task-label.dto.js';
import { UpdateTaskLabelDto } from './dto/update-task-label.dto.js';
import { AssignTaskLabelsDto } from './dto/assign-task-labels.dto.js';
import { AddTaskDependencyDto } from './dto/add-task-dependency.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
  };
}

@Controller('tasks')
@UseGuards(JwtGuard)
export class UserTasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get('my')
  async getMyTasks(
    @Req() request: AuthenticatedRequest,
    @Query('organizationId') organizationId?: string,
    @Query('workspaceType') workspaceType?: WorkspaceType,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('priority') priority?: TaskPriority,
    @Query('status') status?: BoardColumnType,
    @Query('scheduled') scheduled?: 'scheduled' | 'unscheduled',
  ) {
    return this.tasksService.getMyTasks(request.user.sub, {
      organizationId,
      workspaceType,
      page: page !== undefined ? Number(page) : undefined,
      limit: limit !== undefined ? Number(limit) : undefined,
      search,
      priority,
      status,
      scheduled,
    });
  }

  @Get('dashboard')
  async getDashboardOverview(
    @Req() request: AuthenticatedRequest,
    @Query('organizationId') organizationId?: string,
    @Query('workspaceType') workspaceType?: WorkspaceType,
    @Query('orgPage') orgPage?: string,
    @Query('orgLimit') orgLimit?: string,
    @Query('projectPage') projectPage?: string,
    @Query('projectLimit') projectLimit?: string,
    @Query('boardPage') boardPage?: string,
    @Query('boardLimit') boardLimit?: string,
    @Query('taskPage') taskPage?: string,
    @Query('taskLimit') taskLimit?: string,
    @Query('search') search?: string,
    @Query('stageFilter') stageFilter?: BoardColumnType,
    @Query('priority') priority?: TaskPriority,
    @Query('assignedToMeOnly') assignedToMeOnly?: string,
    @Query('overdueOnly') overdueOnly?: string,
  ) {
    return this.tasksService.getDashboardOverview(request.user.sub, {
      organizationId,
      workspaceType,
      orgPage: orgPage !== undefined ? Number(orgPage) : undefined,
      orgLimit: orgLimit !== undefined ? Number(orgLimit) : undefined,
      projectPage: projectPage !== undefined ? Number(projectPage) : undefined,
      projectLimit: projectLimit !== undefined ? Number(projectLimit) : undefined,
      boardPage: boardPage !== undefined ? Number(boardPage) : undefined,
      boardLimit: boardLimit !== undefined ? Number(boardLimit) : undefined,
      taskPage: taskPage !== undefined ? Number(taskPage) : undefined,
      taskLimit: taskLimit !== undefined ? Number(taskLimit) : undefined,
      search,
      stageFilter,
      priority,
      assignedToMeOnly: assignedToMeOnly === 'true',
      overdueOnly: overdueOnly === 'true',
    });
  }

  @Get('my-space')
  async getMySpace(
    @Req() request: AuthenticatedRequest,
    @Query('tab') tab?: 'ALL' | 'PRIVATE' | 'ASSIGNED',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('projectPage') projectPage?: string,
    @Query('projectLimit') projectLimit?: string,
  ) {
    return this.tasksService.getMySpace(request.user.sub, {
      tab,
      page: page !== undefined ? Number(page) : undefined,
      limit: limit !== undefined ? Number(limit) : undefined,
      projectPage: projectPage !== undefined ? Number(projectPage) : undefined,
      projectLimit: projectLimit !== undefined ? Number(projectLimit) : undefined,
    });
  }
}

@Controller('projects/:projectId')
@UseGuards(JwtGuard)
export class ProjectBoardWorkspaceController {
  constructor(private readonly tasksService: TasksService) {}

  @Get('workspace')
  async getProjectBoardWorkspace(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
    @Query('boardId') boardId?: string,
  ) {
    const safeBoardId =
      boardId && /^[0-9a-f-]{36}$/i.test(boardId) ? boardId : undefined;
    return this.tasksService.getProjectBoardWorkspace(
      projectId,
      request.user.sub,
      safeBoardId,
    );
  }
}

@Controller('projects/:projectId/boards/:boardId/tasks')
@UseGuards(JwtGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  // --- Task CRUD ---

  @Post()
  async createTask(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Body() dto: CreateTaskDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.createTask(
      projectId,
      boardId,
      request.user.sub,
      dto,
    );
  }

  @Get()
  async getTasks(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Req() request: AuthenticatedRequest,
    @Query('mine') mine?: string,
  ) {
    return this.tasksService.getTasksByBoard(
      projectId,
      boardId,
      request.user.sub,
      undefined,
      mine === 'true',
    );
  }

  // --- Labels (project-level) ---

  @Get('labels')
  async getTaskLabels(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.getTaskLabels(projectId, request.user.sub);
  }

  @Post('labels')
  async createTaskLabel(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateTaskLabelDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.createTaskLabel(
      projectId,
      request.user.sub,
      dto,
    );
  }

  @Patch('labels/:labelId')
  async updateTaskLabel(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('labelId', ParseUUIDPipe) labelId: string,
    @Body() dto: UpdateTaskLabelDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.updateTaskLabel(
      projectId,
      labelId,
      request.user.sub,
      dto,
    );
  }

  @Delete('labels/:labelId')
  async deleteTaskLabel(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('labelId', ParseUUIDPipe) labelId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.deleteTaskLabel(
      projectId,
      labelId,
      request.user.sub,
    );
  }

  @Get(':taskId')
  async getTaskById(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.getTaskById(
      projectId,
      boardId,
      taskId,
      request.user.sub,
    );
  }

  @Patch(':taskId')
  async updateTask(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: UpdateTaskDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.updateTask(
      projectId,
      boardId,
      taskId,
      request.user.sub,
      dto,
    );
  }

  @Delete(':taskId')
  async deleteTask(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.deleteTask(
      projectId,
      boardId,
      taskId,
      request.user.sub,
    );
  }

  // --- Move task ---

  @Patch(':taskId/move')
  async moveTask(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: MoveTaskDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.moveTask(
      projectId,
      boardId,
      taskId,
      request.user.sub,
      dto,
    );
  }

  // --- Assignees ---

  @Post(':taskId/assign')
  async assignTask(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: AssignTaskDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.assignTask(
      projectId,
      boardId,
      taskId,
      request.user.sub,
      dto,
    );
  }

  @Delete(':taskId/assign/:userId')
  async unassignTask(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.unassignTask(
      projectId,
      boardId,
      taskId,
      request.user.sub,
      userId,
    );
  }

  @Post(':taskId/labels')
  async assignTaskLabels(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: AssignTaskLabelsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.assignTaskLabels(
      projectId,
      boardId,
      taskId,
      request.user.sub,
      dto,
    );
  }

  @Delete(':taskId/labels/:labelId')
  async unassignTaskLabel(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('labelId', ParseUUIDPipe) labelId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.unassignTaskLabel(
      projectId,
      boardId,
      taskId,
      labelId,
      request.user.sub,
    );
  }

  // --- Dependencies ---

  @Post(':taskId/dependencies')
  async addTaskDependency(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: AddTaskDependencyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.addTaskDependency(
      projectId,
      boardId,
      taskId,
      request.user.sub,
      dto,
    );
  }

  @Delete(':taskId/dependencies/:dependsOnTaskId')
  async removeTaskDependency(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('dependsOnTaskId', ParseUUIDPipe) dependsOnTaskId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.removeTaskDependency(
      projectId,
      boardId,
      taskId,
      dependsOnTaskId,
      request.user.sub,
    );
  }
}
