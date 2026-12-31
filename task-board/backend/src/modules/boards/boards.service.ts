import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';

import { Board } from './entities/board.entity.js';
import { BoardColumn, BoardColumnType } from './entities/board-column.entity.js';
import { DEFAULT_BOARD_COLUMNS } from './board-columns.constants.js';
import { Project } from '../projects/entities/project.entity.js';
import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';
import { ProjectMember, ProjectRole } from '../projects/entities/project-member.entity.js';
import { CreateBoardDto } from './dto/create-board.dto.js';
import { ProjectAccessService } from '../projects/project-access.service.js';
import { UpdateBoardDto } from './dto/update-board.dto.js';
import { ReorderBoardsDto } from './dto/reorder-boards.dto.js';
import { CreateBoardColumnDto } from './dto/create-board-column.dto.js';
import { UpdateBoardColumnDto } from './dto/update-board-column.dto.js';
import { ReorderColumnsDto } from './dto/reorder-columns.dto.js';

const STATIC_COLUMNS_ERROR =
  'Board columns are static (To Do, In Progress, Review, Done) and cannot be modified';

@Injectable()
export class BoardsService {
  private readonly pendingDefaultBoards = new Map<string, Promise<Board>>();
  private readonly pendingStaticColumns = new Map<string, Promise<BoardColumn[]>>();

  constructor(
    @InjectRepository(Board)
    private readonly boardRepo: Repository<Board>,

    @InjectRepository(BoardColumn)
    private readonly boardColumnRepo: Repository<BoardColumn>,

    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,

    @InjectRepository(OrganizationMember)
    private readonly organizationMemberRepo: Repository<OrganizationMember>,

    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo: Repository<ProjectMember>,

    @InjectDataSource()
    private readonly dataSource: DataSource,

    @Optional()
    private readonly projectAccessService?: ProjectAccessService,
  ) {}

  private async findProject(projectId: string): Promise<Project> {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return project;
  }

  private async ensureStaticColumns(boardId: string): Promise<BoardColumn[]> {
    const existingPromise = this.pendingStaticColumns.get(boardId);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = this.syncStaticColumns(boardId).finally(() => {
      this.pendingStaticColumns.delete(boardId);
    });
    this.pendingStaticColumns.set(boardId, promise);
    return promise;
  }

  private async syncStaticColumns(boardId: string): Promise<BoardColumn[]> {
    const existing = await this.boardColumnRepo.find({
      where: { boardId },
      order: { position: 'ASC', createdAt: 'ASC' },
    });

    const columnsByType = new Map<BoardColumnType, BoardColumn>();
    for (const col of existing) {
      if (!columnsByType.has(col.type)) {
        columnsByType.set(col.type, col);
      }
    }

    const orderedStatic: BoardColumn[] = [];
    for (const spec of DEFAULT_BOARD_COLUMNS) {
      const match = columnsByType.get(spec.type);
      if (match) {
        if (match.position !== spec.position) {
          match.position = spec.position;
          await this.boardColumnRepo.update(
            { id: match.id },
            { position: spec.position },
          );
        }
        orderedStatic.push(match);
      } else {
        const created = this.boardColumnRepo.create({
          boardId,
          name: spec.name,
          type: spec.type,
          color: spec.color,
          position: spec.position,
        });
        orderedStatic.push(await this.boardColumnRepo.save(created));
      }
    }

    // Preserve any legacy extra/custom columns after the 4 static workflow columns
    const usedIds = new Set(orderedStatic.map((c) => c.id));
    const extras = existing.filter((c) => !usedIds.has(c.id));
    for (let i = 0; i < extras.length; i++) {
      const targetPos = DEFAULT_BOARD_COLUMNS.length + i;
      if (extras[i].position !== targetPos) {
        extras[i].position = targetPos;
        await this.boardColumnRepo.update(
          { id: extras[i].id },
          { position: targetPos },
        );
      }
    }

    return [...orderedStatic, ...extras];
  }

  private async findBoard(boardId: string): Promise<Board> {
    const board = await this.boardRepo.findOne({ where: { id: boardId } });
    if (!board) {
      throw new NotFoundException('Board not found');
    }
    return board;
  }

  private async findBoardColumn(columnId: string): Promise<BoardColumn> {
    const column = await this.boardColumnRepo.findOne({ where: { id: columnId } });
    if (!column) {
      throw new NotFoundException('Board column not found');
    }
    return column;
  }

  private async resolveProjectReadAccess(
    projectId: string,
    userId: string,
  ): Promise<Project> {
    if (this.projectAccessService) {
      const ctx = await this.projectAccessService.assertCanReadProject(
        projectId,
        userId,
      );
      return ctx.project;
    }
    const project = await this.findProject(projectId);
    await this.checkProjectReadAccess(project, userId);
    return project;
  }

  private async ensureStaticColumnsForBoards(
    boardIds: string[],
  ): Promise<Map<string, BoardColumn[]>> {
    if (boardIds.length === 0) {
      return new Map();
    }

    const allCols = await this.boardColumnRepo.find({
      where: { boardId: In(boardIds) },
      order: { position: 'ASC', createdAt: 'ASC' },
    });

    const colsByBoard = new Map<string, BoardColumn[]>();
    for (const col of allCols) {
      const list = colsByBoard.get(col.boardId) ?? [];
      list.push(col);
      colsByBoard.set(col.boardId, list);
    }

    const result = new Map<string, BoardColumn[]>();
    await Promise.all(
      boardIds.map(async (boardId) => {
        const existing = colsByBoard.get(boardId) ?? [];
        const hasAllStaticAligned =
          existing.length >= DEFAULT_BOARD_COLUMNS.length &&
          DEFAULT_BOARD_COLUMNS.every((spec) =>
            existing.some(
              (col) => col.type === spec.type && col.position === spec.position,
            ),
          );

        if (hasAllStaticAligned) {
          result.set(boardId, existing);
        } else {
          result.set(boardId, await this.ensureStaticColumns(boardId));
        }
      }),
    );

    return result;
  }

  // Read access: org OWNER/ADMIN can read all projects; other org members must be
  // assigned to the project (consistent with ProjectsService.getProjectById).
  private async checkProjectReadAccess(
    project: Project,
    userId: string,
  ): Promise<void> {
    if (this.projectAccessService) {
      await this.projectAccessService.assertCanReadProject(project.id, userId);
      return;
    }
    const membership = await this.organizationMemberRepo.findOne({
      where: { organizationId: project.organizationId, userId },
    });
    if (!membership) {
      throw new ForbiddenException('You are not a member of this project organization');
    }

    if (
      membership.role === OrganizationRole.OWNER ||
      membership.role === OrganizationRole.ADMIN
    ) {
      return;
    }

    const projectMembership = await this.projectMemberRepo.findOne({
      where: { projectId: project.id, userId },
    });
    if (!projectMembership) {
      throw new ForbiddenException('You are not a member of this project');
    }
  }

  // Write access: org OWNER/ADMIN, or project MANAGER/ADMIN
  private async checkProjectWriteAccess(
    project: Project,
    userId: string,
    permission: 'canCreate' | 'canEdit' | 'canDelete' = 'canEdit',
  ): Promise<void> {
    if (this.projectAccessService) {
      await this.projectAccessService.assertCanManageBoardsOrMembers(
        project.id,
        userId,
        'Only project Manager/Admin or organization Owner/Admin can manage boards',
        permission,
      );
      return;
    }
    const orgMembership = await this.organizationMemberRepo.findOne({
      where: { organizationId: project.organizationId, userId },
    });
    if (!orgMembership) {
      throw new ForbiddenException('You are not a member of this project organization');
    }

    // Organization OWNER and ADMIN have full access
    if (
      orgMembership.role === OrganizationRole.OWNER ||
      orgMembership.role === OrganizationRole.ADMIN
    ) {
      return;
    }

    // Otherwise must be project MANAGER or ADMIN
    const projectMembership = await this.projectMemberRepo.findOne({
      where: { projectId: project.id, userId },
    });
    if (
      !projectMembership ||
      !([ProjectRole.MANAGER, ProjectRole.ADMIN] as ProjectRole[]).includes(
        projectMembership.role,
      )
    ) {
      throw new ForbiddenException(
        'Only project Manager/Admin or organization Owner/Admin can manage boards',
      );
    }
  }

  async createBoard(projectId: string, userId: string, dto: CreateBoardDto) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId, 'canCreate');

    // Create the board and its static columns atomically. Serializing on the
    // project row also keeps concurrent board creations from computing the same
    // position / isDefault values.
    const { savedBoard, savedColumns } = await this.dataSource.transaction(
      async (manager) => {
        await manager
          .getRepository(Project)
          .findOne({
            where: { id: projectId },
            lock: { mode: 'pessimistic_write' },
          });

        const boardRepo = manager.getRepository(Board);
        const columnRepo = manager.getRepository(BoardColumn);

        // Prevent multiple default boards: if creating first board, make it default
        const existingBoards = await boardRepo.count({ where: { projectId } });
        const isFirstBoard = existingBoards === 0;
        const lastBoard = await boardRepo.findOne({
          where: { projectId },
          order: { position: 'DESC' },
        });
        const position = lastBoard ? lastBoard.position + 1 : 0;

        const board = boardRepo.create({
          projectId,
          name: dto.name,
          description: dto.description ?? null,
          position,
          isDefault: isFirstBoard,
          createdById: userId,
        });
        const createdBoard = await boardRepo.save(board);

        const createdColumns: BoardColumn[] = [];
        for (const col of DEFAULT_BOARD_COLUMNS) {
          const column = columnRepo.create({
            boardId: createdBoard.id,
            name: col.name,
            type: col.type,
            color: col.color,
            position: col.position,
          });
          createdColumns.push(await columnRepo.save(column));
        }

        return { savedBoard: createdBoard, savedColumns: createdColumns };
      },
    );

    return {
      id: savedBoard.id,
      name: savedBoard.name,
      description: savedBoard.description,
      position: savedBoard.position,
      isDefault: savedBoard.isDefault,
      projectId: savedBoard.projectId,
      createdById: savedBoard.createdById,
      createdAt: savedBoard.createdAt,
      updatedAt: savedBoard.updatedAt,
      columns: savedColumns.map((c) => ({
        id: c.id,
        boardId: c.boardId,
        name: c.name,
        type: c.type,
        color: c.color,
        position: c.position,
        workLimit: c.workLimit,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
    };
  }

  private async ensureDefaultBoardForProject(
    project: Project,
    fallbackUserId: string,
  ): Promise<Board> {
    const existingPromise = this.pendingDefaultBoards.get(project.id);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = (async () => {
      const existing = await this.boardRepo.findOne({
        where: { projectId: project.id },
        order: { position: 'ASC', createdAt: 'ASC' },
      });
      if (existing) {
        return existing;
      }

      const board = this.boardRepo.create({
        projectId: project.id,
        name: `${project.name} Board`,
        description: null,
        position: 0,
        isDefault: true,
        createdById: project.createdById ?? fallbackUserId,
      });
      const saved = await this.boardRepo.save(board);
      await this.ensureStaticColumns(saved.id);
      return saved;
    })().finally(() => {
      this.pendingDefaultBoards.delete(project.id);
    });

    this.pendingDefaultBoards.set(project.id, promise);
    return promise;
  }

  async getBoardsByProject(projectId: string, userId: string) {
    const project = await this.resolveProjectReadAccess(projectId, userId);
    return this.getBoardsForResolvedProject(project, userId);
  }

  /** Fetch boards and static columns for an already-authorized Project entity. */
  async getBoardsForResolvedProject(project: Project, userId: string) {
    let boards = await this.boardRepo.find({
      where: { projectId: project.id },
      order: { position: 'ASC', createdAt: 'DESC' },
    });

    if (boards.length === 0) {
      const created = await this.ensureDefaultBoardForProject(project, userId);
      boards = [created];
    }

    const columnsByBoard = await this.ensureStaticColumnsForBoards(
      boards.map((b) => b.id),
    );

    return boards.map((board) => {
      const columns = columnsByBoard.get(board.id) ?? [];
      return {
        id: board.id,
        name: board.name,
        description: board.description,
        isDefault: board.isDefault,
        projectId: board.projectId,
        createdAt: board.createdAt,
        columns: columns.map((c) => ({
          id: c.id,
          boardId: c.boardId,
          name: c.name,
          type: c.type,
          color: c.color,
          position: c.position,
          workLimit: c.workLimit,
        })),
      };
    });
  }

  async getBoardById(
    projectId: string,
    boardId: string,
    userId: string,
  ) {
    await this.resolveProjectReadAccess(projectId, userId);

    const board = await this.findBoard(boardId);
    if (board.projectId !== projectId) {
      throw new NotFoundException('Board not found in this project');
    }

    const columns = await this.ensureStaticColumns(board.id);

    return {
      id: board.id,
      name: board.name,
      description: board.description,
      isDefault: board.isDefault,
      projectId: board.projectId,
      createdAt: board.createdAt,
      columns: columns.map((c) => ({
        id: c.id,
        boardId: c.boardId,
        name: c.name,
        type: c.type,
        color: c.color,
        position: c.position,
        workLimit: c.workLimit,
      })),
    };
  }

  async updateBoard(
    projectId: string,
    boardId: string,
    userId: string,
    dto: UpdateBoardDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId, 'canEdit');

    const board = await this.findBoard(boardId);
    if (board.projectId !== projectId) {
      throw new NotFoundException('Board not found in this project');
    }

    if (dto.name !== undefined) {
      board.name = dto.name;
    }
    if (dto.description !== undefined) {
      board.description = dto.description;
    }

    const savedBoard = await this.boardRepo.save(board);
    const columns = await this.ensureStaticColumns(savedBoard.id);

    return {
      id: savedBoard.id,
      name: savedBoard.name,
      description: savedBoard.description,
      position: savedBoard.position,
      isDefault: savedBoard.isDefault,
      projectId: savedBoard.projectId,
      createdById: savedBoard.createdById,
      createdAt: savedBoard.createdAt,
      updatedAt: savedBoard.updatedAt,
      columns: columns.map((c) => ({
        id: c.id,
        boardId: c.boardId,
        name: c.name,
        type: c.type,
        color: c.color,
        position: c.position,
        workLimit: c.workLimit,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
    };
  }

  async deleteBoard(projectId: string, boardId: string, userId: string) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId, 'canDelete');

    const board = await this.findBoard(boardId);
    if (board.projectId !== projectId) {
      throw new NotFoundException('Board not found in this project');
    }

    // Count total boards for this project
    const totalBoards = await this.boardRepo.count({ where: { projectId } });
    if (totalBoards <= 1) {
      throw new BadRequestException(
        'Cannot delete the only board. A project must have at least one board.',
      );
    }

    // Check all columns for tasks — do not silently delete user tasks
    const columns = await this.boardColumnRepo.find({
      where: { boardId },
    });
    const { Task } = await import('../tasks/entities/task.entity.js');
    let totalTaskCount = 0;
    const tasksByColumn: Record<string, number> = {};
    for (const column of columns) {
      const count = await this.dataSource
        .getRepository(Task)
        .count({ where: { boardColumnId: column.id } });
      totalTaskCount += count;
      if (count > 0) {
        tasksByColumn[column.name] = count;
      }
    }
    if (totalTaskCount > 0) {
      throw new BadRequestException(
        `Cannot delete board '${board.name}' because it contains ${totalTaskCount} task(s) across its columns: ${Object.entries(tasksByColumn)
          .map(([name, count]) => `${name} (${count})`)
          .join(', ')}. Move or delete all tasks first, then delete columns before removing the board.`,
      );
    }

    // If deleting the default board, promote the next board (by position) to default
    if (board.isDefault) {
      const candidates = await this.boardRepo.find({
        where: { projectId },
        order: { position: 'ASC', createdAt: 'ASC' },
      });
      const replacement = candidates.find((b) => b.id !== boardId);
      if (replacement) {
        await this.dataSource.transaction(async (manager) => {
          await manager.update(Board, { id: board.id }, { isDefault: false });
          await manager.update(Board, { id: replacement.id }, { isDefault: true });
        });
      } else {
        await this.boardRepo.update({ id: board.id }, { isDefault: false });
      }
    }

    await this.boardRepo.remove(board);

    return {
      message: 'Board deleted successfully',
      boardId,
    };
  }

  async reorderBoards(
    projectId: string,
    userId: string,
    dto: ReorderBoardsDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId, 'canEdit');

    // Verify all board IDs belong to this project
    const boards = await this.boardRepo.find({ where: { projectId } });
    const boardIdSet = new Set(boards.map((b) => b.id));
    for (const id of dto.boardIds) {
      if (!boardIdSet.has(id)) {
        throw new NotFoundException(`Board ${id} not found in this project`);
      }
    }

    await this.dataSource.transaction(async (manager) => {
      // Serialize concurrent board ordering changes for this project to avoid
      // deadlocks between interleaved multi-row updates.
      await manager
        .getRepository(Project)
        .findOne({ where: { id: projectId }, lock: { mode: 'pessimistic_write' } });
      for (let i = 0; i < dto.boardIds.length; i++) {
        await manager.update(Board, { id: dto.boardIds[i] }, { position: i });
      }
    });

    return {
      message: 'Boards reordered successfully',
    };
  }

  async createBoardColumn(
    projectId: string,
    boardId: string,
    userId: string,
    _dto: CreateBoardColumnDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId, 'canCreate');

    const board = await this.findBoard(boardId);
    if (board.projectId !== projectId) {
      throw new NotFoundException('Board not found in this project');
    }

    throw new BadRequestException(STATIC_COLUMNS_ERROR);
  }

  async updateBoardColumn(
    projectId: string,
    boardId: string,
    columnId: string,
    userId: string,
    _dto: UpdateBoardColumnDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId, 'canEdit');

    const board = await this.findBoard(boardId);
    if (board.projectId !== projectId) {
      throw new NotFoundException('Board not found in this project');
    }

    const column = await this.findBoardColumn(columnId);
    if (column.boardId !== boardId) {
      throw new NotFoundException('Column not found in this board');
    }

    throw new BadRequestException(STATIC_COLUMNS_ERROR);
  }

  async deleteBoardColumn(
    projectId: string,
    boardId: string,
    columnId: string,
    userId: string,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId, 'canDelete');

    const board = await this.findBoard(boardId);
    if (board.projectId !== projectId) {
      throw new NotFoundException('Board not found in this project');
    }

    const column = await this.findBoardColumn(columnId);
    if (column.boardId !== boardId) {
      throw new NotFoundException('Column not found in this board');
    }

    throw new BadRequestException(STATIC_COLUMNS_ERROR);
  }

  async reorderColumns(
    projectId: string,
    boardId: string,
    userId: string,
    _dto: ReorderColumnsDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId, 'canEdit');

    const board = await this.findBoard(boardId);
    if (board.projectId !== projectId) {
      throw new NotFoundException('Board not found in this project');
    }

    throw new BadRequestException(STATIC_COLUMNS_ERROR);
  }

  async setDefaultBoard(
    projectId: string,
    boardId: string,
    userId: string,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId, 'canEdit');

    const board = await this.findBoard(boardId);
    if (board.projectId !== projectId) {
      throw new NotFoundException('Board not found in this project');
    }

    await this.dataSource.transaction(async (manager) => {
      // Serialize concurrent default-board changes for this project so exactly one
      // board remains default after parallel requests.
      await manager
        .getRepository(Project)
        .findOne({ where: { id: projectId }, lock: { mode: 'pessimistic_write' } });
      // Unset all current defaults for this project
      await manager.update(Board, { projectId, isDefault: true }, { isDefault: false });
      // Set the new default
      await manager.update(Board, { id: boardId }, { isDefault: true });
    });

    return {
      message: 'Default board updated successfully',
      boardId,
    };
  }
}
