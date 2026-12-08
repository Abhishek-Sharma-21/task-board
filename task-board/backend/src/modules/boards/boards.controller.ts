import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { Request } from 'express';

import { BoardsService } from './boards.service.js';
import { JwtGuard } from '../auth/guards/jwt.guard.js';
import { CreateBoardDto } from './dto/create-board.dto.js';
import { UpdateBoardDto } from './dto/update-board.dto.js';
import { ReorderBoardsDto } from './dto/reorder-boards.dto.js';
import { CreateBoardColumnDto } from './dto/create-board-column.dto.js';
import { UpdateBoardColumnDto } from './dto/update-board-column.dto.js';
import { ReorderColumnsDto } from './dto/reorder-columns.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
  };
}

@Controller('projects/:projectId/boards')
@UseGuards(JwtGuard)
export class BoardsController {
  constructor(private readonly boardsService: BoardsService) {}

  // --- Board CRUD ---

  @Post()
  async createBoard(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateBoardDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.createBoard(projectId, request.user.sub, dto);
  }

  @Get()
  async getBoards(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.getBoardsByProject(projectId, request.user.sub);
  }

  @Patch('reorder')
  async reorderBoards(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ReorderBoardsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.reorderBoards(
      projectId,
      request.user.sub,
      dto,
    );
  }

  @Get(':boardId')
  async getBoardById(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.getBoardById(
      projectId,
      boardId,
      request.user.sub,
    );
  }

  @Patch(':boardId')
  async updateBoard(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Body() dto: UpdateBoardDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.updateBoard(
      projectId,
      boardId,
      request.user.sub,
      dto,
    );
  }

  @Delete(':boardId')
  async deleteBoard(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.deleteBoard(
      projectId,
      boardId,
      request.user.sub,
    );
  }

  @Patch(':boardId/default')
  async setDefaultBoard(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.setDefaultBoard(
      projectId,
      boardId,
      request.user.sub,
    );
  }

  // --- Board Column CRUD ---

  @Post(':boardId/columns')
  async createBoardColumn(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Body() dto: CreateBoardColumnDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.createBoardColumn(
      projectId,
      boardId,
      request.user.sub,
      dto,
    );
  }

  @Patch(':boardId/columns/reorder')
  async reorderColumns(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Body() dto: ReorderColumnsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.reorderColumns(
      projectId,
      boardId,
      request.user.sub,
      dto,
    );
  }

  @Patch(':boardId/columns/:columnId')
  async updateBoardColumn(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('columnId', ParseUUIDPipe) columnId: string,
    @Body() dto: UpdateBoardColumnDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.updateBoardColumn(
      projectId,
      boardId,
      columnId,
      request.user.sub,
      dto,
    );
  }

  @Delete(':boardId/columns/:columnId')
  async deleteBoardColumn(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('boardId', ParseUUIDPipe) boardId: string,
    @Param('columnId', ParseUUIDPipe) columnId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardsService.deleteBoardColumn(
      projectId,
      boardId,
      columnId,
      request.user.sub,
    );
  }
}
