import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';

import { Task, TaskPriority } from './entities/task.entity.js';
import { TaskAssignee } from './entities/task-assignee.entity.js';
import { TaskDependency } from './entities/task-dependency.entity.js';
import { TaskLabel } from './entities/task-label.entity.js';
import { TaskLabelAssignment } from './entities/task-label-assignment.entity.js';
import {
  BoardColumn,
  BoardColumnType,
} from '../boards/entities/board-column.entity.js';
import { Board } from '../boards/entities/board.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';
import {
  ProjectMember,
  ProjectRole,
} from '../projects/entities/project-member.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { UpdateTaskDto } from './dto/update-task.dto.js';
import { MoveTaskDto } from './dto/move-task.dto.js';
import { AssignTaskDto } from './dto/assign-task.dto.js';
import { CreateTaskLabelDto } from './dto/create-task-label.dto.js';
import { UpdateTaskLabelDto } from './dto/update-task-label.dto.js';
import { AssignTaskLabelsDto } from './dto/assign-task-labels.dto.js';
import { AddTaskDependencyDto } from './dto/add-task-dependency.dto.js';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepo: Repository<Task>,

    @InjectRepository(TaskAssignee)
    private readonly taskAssigneeRepo: Repository<TaskAssignee>,

    @InjectRepository(TaskDependency)
    private readonly taskDependencyRepo: Repository<TaskDependency>,

    @InjectRepository(TaskLabel)
    private readonly taskLabelRepo: Repository<TaskLabel>,

    @InjectRepository(TaskLabelAssignment)
    private readonly taskLabelAssignmentRepo: Repository<TaskLabelAssignment>,

    @InjectRepository(BoardColumn)
    private readonly boardColumnRepo: Repository<BoardColumn>,

    @InjectRepository(Board)
    private readonly boardRepo: Repository<Board>,

    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,

    @InjectRepository(OrganizationMember)
    private readonly organizationMemberRepo: Repository<OrganizationMember>,

    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo: Repository<ProjectMember>,

    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,

    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  private async findProject(projectId: string): Promise<Project> {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return project;
  }

  private async findBoard(boardId: string): Promise<Board> {
    const board = await this.boardRepo.findOne({ where: { id: boardId } });
    if (!board) {
      throw new NotFoundException('Board not found');
    }
    return board;
  }

  private async findBoardColumn(columnId: string): Promise<BoardColumn> {
    const column = await this.boardColumnRepo.findOne({
      where: { id: columnId },
    });
    if (!column) {
      throw new NotFoundException('Board column not found');
    }
    return column;
  }

  private async findTask(taskId: string): Promise<Task> {
    const task = await this.taskRepo.findOne({ where: { id: taskId } });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    return task;
  }

  private validateDateRange(
    startDate: Date | null,
    dueDate: Date | null,
  ): void {
    if (startDate && dueDate && dueDate < startDate) {
      throw new BadRequestException(
        'Due date cannot be earlier than start date',
      );
    }
  }

  private async verifyBoardInProject(
    projectId: string,
    boardId: string,
  ): Promise<Board> {
    const board = await this.findBoard(boardId);
    if (board.projectId !== projectId) {
      throw new NotFoundException('Board not found in this project');
    }
    return board;
  }

  // Read access: org OWNER/ADMIN can read all projects; other org members must be
  // assigned to the project (consistent with ProjectsService.getProjectById).
  private async checkProjectReadAccess(
    project: Project,
    userId: string,
  ): Promise<void> {
    const membership = await this.organizationMemberRepo.findOne({
      where: { organizationId: project.organizationId, userId },
    });
    if (!membership) {
      throw new ForbiddenException(
        'You are not a member of this project organization',
      );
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

  // Write access: org OWNER/ADMIN, or project MANAGER/ADMIN/MEMBER (Viewer is read-only)
  private async checkProjectWriteAccess(
    project: Project,
    userId: string,
  ): Promise<void> {
    const orgMembership = await this.organizationMemberRepo.findOne({
      where: { organizationId: project.organizationId, userId },
    });
    if (!orgMembership) {
      throw new ForbiddenException(
        'You are not a member of this project organization',
      );
    }

    if (
      orgMembership.role === OrganizationRole.OWNER ||
      orgMembership.role === OrganizationRole.ADMIN
    ) {
      return;
    }

    const projectMembership = await this.projectMemberRepo.findOne({
      where: { projectId: project.id, userId },
    });
    if (
      !projectMembership ||
      !(
        [
          ProjectRole.MANAGER,
          ProjectRole.ADMIN,
          ProjectRole.MEMBER,
        ] as ProjectRole[]
      ).includes(projectMembership.role)
    ) {
      throw new ForbiddenException(
        'Only project members, managers/admins, or organization owners/admins can manage tasks',
      );
    }
  }

  // --- Cross-project tasks & workspace dashboard for current user ---

  private async loadWorkspaceOverviewData(userId: string) {
    const orgMemberships = await this.organizationMemberRepo.find({
      where: { userId },
      relations: { organization: true },
      order: { joinedAt: 'DESC' },
    });
    if (orgMemberships.length === 0) {
      return {
        orgMemberships: [],
        projects: [],
        boards: [],
        columns: [],
        tasks: [],
      };
    }

    const orgIds = orgMemberships.map((m) => m.organizationId);
    const projects = await this.projectRepo.find({
      where: { organizationId: In(orgIds) },
      order: { updatedAt: 'DESC' },
    });

    if (projects.length === 0) {
      return {
        orgMemberships,
        projects: [],
        boards: [],
        columns: [],
        tasks: [],
      };
    }

    const projectIds = projects.map((p) => p.id);
    const boards = await this.boardRepo.find({
      where: { projectId: In(projectIds) },
      order: { position: 'ASC', createdAt: 'ASC' },
    });

    if (boards.length === 0) {
      return {
        orgMemberships,
        projects,
        boards: [],
        columns: [],
        tasks: [],
      };
    }

    const boardIds = boards.map((b) => b.id);
    const [columns, tasks] = await Promise.all([
      this.boardColumnRepo.find({
        where: { boardId: In(boardIds) },
      }),
      this.taskRepo.find({
        where: { boardId: In(boardIds) },
        order: { updatedAt: 'DESC' },
      }),
    ]);

    return { orgMemberships, projects, boards, columns, tasks };
  }

  private async enrichTasksWithContext(
    tasks: Task[],
    orgMemberships: OrganizationMember[],
    projects: Project[],
    boards: Board[],
    columns: BoardColumn[],
  ) {
    if (tasks.length === 0) {
      return [];
    }
    const orgMap = new Map(
      orgMemberships.map((m) => [m.organizationId, m.organization]),
    );
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const boardMap = new Map(boards.map((b) => [b.id, b]));
    const columnMap = new Map(columns.map((c) => [c.id, c]));

    const formatted = await Promise.all(tasks.map((t) => this.formatTask(t)));
    return formatted.map((task) => {
      const project = projectMap.get(task.projectId);
      const org = project ? orgMap.get(project.organizationId) : undefined;
      const board = boardMap.get(task.boardId);
      const column = columnMap.get(task.boardColumnId);
      return {
        ...task,
        organizationId: project?.organizationId ?? '',
        organizationName: org?.name ?? 'Organization',
        projectName: project?.name ?? 'Project',
        boardName: board?.name ?? 'Board',
        columnName: column?.name ?? 'Column',
        columnType: column?.type ?? BoardColumnType.CUSTOM,
      };
    });
  }

  async getMyTasks(userId: string) {
    const { orgMemberships, projects, boards, columns, tasks } =
      await this.loadWorkspaceOverviewData(userId);
    return this.enrichTasksWithContext(
      tasks,
      orgMemberships,
      projects,
      boards,
      columns,
    );
  }

  async getDashboardOverview(userId: string) {
    const { orgMemberships, projects, boards, columns, tasks } =
      await this.loadWorkspaceOverviewData(userId);

    const enrichedTasks = await this.enrichTasksWithContext(
      tasks,
      orgMemberships,
      projects,
      boards,
      columns,
    );

    const orgMap = new Map(
      orgMemberships.map((m) => [m.organizationId, m.organization]),
    );
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    const projectCountByOrg = new Map<string, number>();
    const boardCountByOrg = new Map<string, number>();
    const taskCountByOrg = new Map<string, number>();
    const boardCountByProject = new Map<string, number>();
    const taskCountByProject = new Map<string, number>();
    const columnCountByBoard = new Map<string, number>();
    const taskCountByBoard = new Map<string, number>();
    const doneCountByBoard = new Map<string, number>();

    for (const project of projects) {
      projectCountByOrg.set(
        project.organizationId,
        (projectCountByOrg.get(project.organizationId) ?? 0) + 1,
      );
    }

    for (const board of boards) {
      boardCountByProject.set(
        board.projectId,
        (boardCountByProject.get(board.projectId) ?? 0) + 1,
      );
      const project = projectMap.get(board.projectId);
      if (project) {
        boardCountByOrg.set(
          project.organizationId,
          (boardCountByOrg.get(project.organizationId) ?? 0) + 1,
        );
      }
    }

    for (const column of columns) {
      columnCountByBoard.set(
        column.boardId,
        (columnCountByBoard.get(column.boardId) ?? 0) + 1,
      );
    }

    for (const task of enrichedTasks) {
      taskCountByBoard.set(
        task.boardId,
        (taskCountByBoard.get(task.boardId) ?? 0) + 1,
      );
      if (task.columnType === BoardColumnType.DONE) {
        doneCountByBoard.set(
          task.boardId,
          (doneCountByBoard.get(task.boardId) ?? 0) + 1,
        );
      }
      taskCountByProject.set(
        task.projectId,
        (taskCountByProject.get(task.projectId) ?? 0) + 1,
      );
      if (task.organizationId) {
        taskCountByOrg.set(
          task.organizationId,
          (taskCountByOrg.get(task.organizationId) ?? 0) + 1,
        );
      }
    }

    return {
      organizations: orgMemberships
        .filter((m) => Boolean(m.organization))
        .map((m) => ({
          id: m.organization.id,
          name: m.organization.name,
          description: m.organization.description,
          role: m.role,
          joinedAt: m.joinedAt,
          projectCount: projectCountByOrg.get(m.organization.id) ?? 0,
          boardCount: boardCountByOrg.get(m.organization.id) ?? 0,
          taskCount: taskCountByOrg.get(m.organization.id) ?? 0,
        })),
      projects: projects.map((project) => ({
        id: project.id,
        organizationId: project.organizationId,
        organizationName:
          orgMap.get(project.organizationId)?.name ?? 'Organization',
        name: project.name,
        description: project.description,
        status: project.status,
        priority: project.priority,
        startDate: project.startDate,
        dueDate: project.dueDate,
        archivedAt: project.archivedAt,
        boardCount: boardCountByProject.get(project.id) ?? 0,
        taskCount: taskCountByProject.get(project.id) ?? 0,
      })),
      boards: boards.map((board) => {
        const project = projectMap.get(board.projectId);
        const orgId = project?.organizationId ?? '';
        return {
          id: board.id,
          projectId: board.projectId,
          projectName: project?.name ?? 'Project',
          organizationId: orgId,
          organizationName: (orgId ? orgMap.get(orgId)?.name : undefined) ?? 'Organization',
          name: board.name,
          description: board.description,
          isDefault: board.isDefault,
          position: board.position,
          columnCount: columnCountByBoard.get(board.id) ?? 0,
          taskCount: taskCountByBoard.get(board.id) ?? 0,
          doneCount: doneCountByBoard.get(board.id) ?? 0,
        };
      }),
      tasks: enrichedTasks,
    };
  }

  // --- Task CRUD ---

  async createTask(
    projectId: string,
    boardId: string,
    userId: string,
    dto: CreateTaskDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const column = await this.findBoardColumn(dto.boardColumnId);
    if (column.boardId !== boardId) {
      throw new NotFoundException('Column not found in this board');
    }

    if (dto.parentTaskId) {
      const parentTask = await this.taskRepo.findOne({
        where: { id: dto.parentTaskId, boardId },
      });
      if (!parentTask) {
        throw new NotFoundException('Parent task not found in this board');
      }
    }

    if (dto.estimateMinutes !== undefined && dto.estimateMinutes < 0) {
      throw new BadRequestException('Estimate minutes must be non-negative');
    }

    const startDate = dto.startDate ? new Date(dto.startDate) : null;
    const dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    this.validateDateRange(startDate, dueDate);

    const lastTask = await this.taskRepo.findOne({
      where: { boardColumnId: column.id },
      order: { position: 'DESC' },
    });
    const position = lastTask ? lastTask.position + 1 : 0;

    const task = this.taskRepo.create({
      projectId,
      boardId,
      boardColumnId: column.id,
      title: dto.title,
      description: dto.description ?? null,
      priority: dto.priority ?? TaskPriority.MEDIUM,
      startDate,
      dueDate,
      parentTaskId: dto.parentTaskId ?? null,
      position,
      estimateMinutes: dto.estimateMinutes ?? null,
      completedAt: column.type === BoardColumnType.DONE ? new Date() : null,
      createdById: userId,
    });

    const savedTask = await this.taskRepo.save(task);

    if (dto.assigneeIds && dto.assigneeIds.length > 0) {
      await this.assignUsersToTask(
        savedTask.id,
        dto.assigneeIds,
        userId,
        project.organizationId,
      );
    }

    if (dto.labelIds && dto.labelIds.length > 0) {
      await this.assignLabelsToTask(projectId, savedTask.id, dto.labelIds);
    }

    return this.getTaskById(projectId, boardId, savedTask.id, userId);
  }

  async getTasksByBoard(
    projectId: string,
    boardId: string,
    userId: string,
    boardColumnId?: string,
    mineOnly = false,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectReadAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const where: Record<string, unknown> = { boardId };
    if (boardColumnId) {
      const column = await this.findBoardColumn(boardColumnId);
      if (column.boardId !== boardId) {
        throw new NotFoundException('Column not found in this board');
      }
      where.boardColumnId = boardColumnId;
    }

    const tasks = await this.taskRepo.find({
      where,
      order: { position: 'ASC', createdAt: 'DESC' },
    });

    const formatted = await Promise.all(tasks.map((t) => this.formatTask(t)));
    if (!mineOnly) {
      return formatted;
    }

    return formatted.filter(
      (task) =>
        task.assignees.some((a) => a.id === userId) ||
        (task.assignees.length === 0 && task.createdById === userId),
    );
  }

  async getTaskById(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectReadAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    return this.formatTask(task);
  }

  async updateTask(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
    dto: UpdateTaskDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    if (dto.estimateMinutes !== undefined && dto.estimateMinutes !== null && dto.estimateMinutes < 0) {
      throw new BadRequestException('Estimate minutes must be non-negative');
    }

    if (dto.parentTaskId !== undefined) {
      if (dto.parentTaskId === taskId) {
        throw new BadRequestException('A task cannot be its own parent');
      }
      if (dto.parentTaskId !== null) {
        const parentTask = await this.taskRepo.findOne({
          where: { id: dto.parentTaskId, boardId },
        });
        if (!parentTask) {
          throw new NotFoundException('Parent task not found in this board');
        }
      }
      task.parentTaskId = dto.parentTaskId;
    }

    if (dto.title !== undefined) task.title = dto.title;
    if (dto.description !== undefined) task.description = dto.description;
    if (dto.boardColumnId !== undefined && dto.boardColumnId !== task.boardColumnId) {
      const column = await this.findBoardColumn(dto.boardColumnId);
      if (column.boardId !== boardId) {
        throw new NotFoundException('Column not found in this board');
      }
      task.boardColumnId = column.id;
      task.completedAt =
        column.type === BoardColumnType.DONE
          ? task.completedAt ?? new Date()
          : null;
    }
    if (dto.priority !== undefined) task.priority = dto.priority;

    const nextStartDate =
      dto.startDate !== undefined
        ? dto.startDate
          ? new Date(dto.startDate)
          : null
        : task.startDate;
    const nextDueDate =
      dto.dueDate !== undefined
        ? dto.dueDate
          ? new Date(dto.dueDate)
          : null
        : task.dueDate;
    this.validateDateRange(nextStartDate, nextDueDate);

    if (dto.startDate !== undefined) {
      task.startDate = nextStartDate;
    }
    if (dto.dueDate !== undefined) {
      task.dueDate = nextDueDate;
    }
    if (dto.estimateMinutes !== undefined) {
      task.estimateMinutes = dto.estimateMinutes;
    }

    const savedTask = await this.taskRepo.save(task);
    return this.formatTask(savedTask);
  }

  async deleteTask(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    const columnId = task.boardColumnId;
    await this.taskDependencyRepo.delete({ dependsOnTaskId: taskId });
    await this.taskDependencyRepo.delete({ taskId });
    await this.taskRepo.remove(task);

    // Compact remaining positions in the column
    const remaining = await this.taskRepo.find({
      where: { boardColumnId: columnId },
      order: { position: 'ASC', createdAt: 'ASC' },
    });
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].position !== i) {
        await this.taskRepo.update({ id: remaining[i].id }, { position: i });
      }
    }

    return {
      message: 'Task deleted successfully',
      taskId,
    };
  }

  // --- Move task between columns / reorder ---

  async moveTask(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
    dto: MoveTaskDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    const targetColumn = await this.findBoardColumn(dto.boardColumnId);
    if (targetColumn.boardId !== boardId) {
      throw new NotFoundException('Column not found in this board');
    }

    const sourceColumnId = task.boardColumnId;
    const isSameColumn = sourceColumnId === targetColumn.id;

    await this.dataSource.transaction(async (manager) => {
      const targetTasks = await manager.find(Task, {
        where: { boardColumnId: targetColumn.id },
        order: { position: 'ASC', createdAt: 'ASC' },
      });

      const filteredTarget = targetTasks.filter((t) => t.id !== taskId);
      const rawPos = dto.position ?? filteredTarget.length;
      const clampedPos = Math.max(0, Math.min(rawPos, filteredTarget.length));

      const completedAt =
        targetColumn.type === BoardColumnType.DONE
          ? task.completedAt ?? new Date()
          : null;

      task.boardColumnId = targetColumn.id;
      task.completedAt = completedAt;

      filteredTarget.splice(clampedPos, 0, task);

      for (let i = 0; i < filteredTarget.length; i++) {
        const item = filteredTarget[i];
        await manager.update(
          Task,
          { id: item.id },
          item.id === taskId
            ? {
                boardColumnId: targetColumn.id,
                position: i,
                completedAt,
              }
            : { position: i },
        );
      }

      if (!isSameColumn) {
        const sourceTasks = await manager.find(Task, {
          where: { boardColumnId: sourceColumnId },
          order: { position: 'ASC', createdAt: 'ASC' },
        });
        for (let i = 0; i < sourceTasks.length; i++) {
          if (sourceTasks[i].position !== i) {
            await manager.update(Task, { id: sourceTasks[i].id }, { position: i });
          }
        }
      }
    });

    return this.formatTask(await this.findTask(taskId));
  }

  // --- Assignees ---

  private async assignUsersToTask(
    taskId: string,
    userIds: string[],
    assignedById: string,
    organizationId: string,
  ) {
    const uniqueUserIds = [...new Set(userIds)];
    if (uniqueUserIds.length === 0) return;

    const users = await this.userRepo.findBy({ id: In(uniqueUserIds) });
    if (users.length !== uniqueUserIds.length) {
      throw new NotFoundException('One or more users not found');
    }

    const organizationMembers = await this.organizationMemberRepo.findBy({
      organizationId,
      userId: In(uniqueUserIds),
    });
    if (organizationMembers.length !== uniqueUserIds.length) {
      throw new BadRequestException(
        'One or more users are not members of this organization',
      );
    }

    const existing = await this.taskAssigneeRepo.find({ where: { taskId } });
    const existingUserIds = new Set(existing.map((a) => a.userId));

    const toAssign = uniqueUserIds.filter((uid) => !existingUserIds.has(uid));
    for (const userId of toAssign) {
      const assignment = this.taskAssigneeRepo.create({
        taskId,
        userId,
        assignedById,
      });
      await this.taskAssigneeRepo.save(assignment);
    }
  }

  private async assignLabelsToTask(
    projectId: string,
    taskId: string,
    labelIds: string[],
  ) {
    const uniqueLabelIds = [...new Set(labelIds)];
    if (uniqueLabelIds.length === 0) return;

    const labels = await this.taskLabelRepo.findBy({ id: In(uniqueLabelIds) });
    if (labels.length !== uniqueLabelIds.length) {
      throw new NotFoundException('One or more labels not found');
    }
    for (const label of labels) {
      if (label.projectId !== projectId) {
        throw new BadRequestException(
          `Label ${label.name} does not belong to this project`,
        );
      }
    }

    const existing = await this.taskLabelAssignmentRepo.find({
      where: { taskId },
    });
    const existingLabelIds = new Set(existing.map((a) => a.labelId));

    const toAssign = uniqueLabelIds.filter((lid) => !existingLabelIds.has(lid));
    for (const labelId of toAssign) {
      const assignment = this.taskLabelAssignmentRepo.create({
        taskId,
        labelId,
      });
      await this.taskLabelAssignmentRepo.save(assignment);
    }
  }

  async assignTask(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
    dto: AssignTaskDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    await this.assignUsersToTask(
      taskId,
      dto.assignees.map((a) => a.userId),
      userId,
      project.organizationId,
    );

    return this.formatTask(await this.findTask(taskId));
  }

  async unassignTask(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
    assigneeUserId: string,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    await this.taskAssigneeRepo.delete({ taskId, userId: assigneeUserId });

    return this.formatTask(await this.findTask(taskId));
  }

  // --- Labels ---

  async createTaskLabel(
    projectId: string,
    userId: string,
    dto: CreateTaskLabelDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);

    const existing = await this.taskLabelRepo.findOne({
      where: { projectId, name: dto.name },
    });
    if (existing) {
      throw new ConflictException(`Label "${dto.name}" already exists in this project`);
    }

    const label = this.taskLabelRepo.create({
      projectId,
      name: dto.name,
      color: dto.color ?? '#808080',
    });
    const savedLabel = await this.taskLabelRepo.save(label);

    return {
      id: savedLabel.id,
      projectId: savedLabel.projectId,
      name: savedLabel.name,
      color: savedLabel.color,
      createdAt: savedLabel.createdAt,
    };
  }

  async getTaskLabels(projectId: string, userId: string) {
    const project = await this.findProject(projectId);
    await this.checkProjectReadAccess(project, userId);

    const labels = await this.taskLabelRepo.find({
      where: { projectId },
      order: { name: 'ASC' },
    });

    return labels.map((l) => ({
      id: l.id,
      projectId: l.projectId,
      name: l.name,
      color: l.color,
      createdAt: l.createdAt,
    }));
  }

  async updateTaskLabel(
    projectId: string,
    labelId: string,
    userId: string,
    dto: UpdateTaskLabelDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);

    const label = await this.taskLabelRepo.findOne({ where: { id: labelId } });
    if (!label || label.projectId !== projectId) {
      throw new NotFoundException('Label not found in this project');
    }

    if (dto.name !== undefined && dto.name !== label.name) {
      const duplicate = await this.taskLabelRepo.findOne({
        where: { projectId, name: dto.name },
      });
      if (duplicate) {
        throw new ConflictException(`Label "${dto.name}" already exists in this project`);
      }
      label.name = dto.name;
    }

    if (dto.color !== undefined) {
      label.color = dto.color;
    }

    const saved = await this.taskLabelRepo.save(label);
    return {
      id: saved.id,
      projectId: saved.projectId,
      name: saved.name,
      color: saved.color,
      createdAt: saved.createdAt,
    };
  }

  async deleteTaskLabel(projectId: string, labelId: string, userId: string) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);

    const label = await this.taskLabelRepo.findOne({ where: { id: labelId } });
    if (!label || label.projectId !== projectId) {
      throw new NotFoundException('Label not found in this project');
    }

    await this.taskLabelRepo.remove(label);
    return { message: 'Label deleted successfully', labelId };
  }

  async assignTaskLabels(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
    dto: AssignTaskLabelsDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    await this.assignLabelsToTask(projectId, taskId, dto.labelIds);

    return this.formatTask(await this.findTask(taskId));
  }

  async unassignTaskLabel(
    projectId: string,
    boardId: string,
    taskId: string,
    labelId: string,
    userId: string,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    await this.taskLabelAssignmentRepo.delete({ taskId, labelId });

    return this.formatTask(await this.findTask(taskId));
  }

  // --- Dependencies ---

  async addTaskDependency(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
    dto: AddTaskDependencyDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    if (dto.dependsOnTaskId === taskId) {
      throw new BadRequestException('A task cannot depend on itself');
    }

    const dependsOnTask = await this.findTask(dto.dependsOnTaskId);
    if (dependsOnTask.boardId !== boardId) {
      throw new NotFoundException('Dependent task not found in this board');
    }

    const alreadyLinked = await this.taskDependencyRepo.findOne({
      where: { taskId, dependsOnTaskId: dto.dependsOnTaskId },
    });
    if (alreadyLinked) {
      throw new ConflictException('This dependency already exists');
    }

    // BFS cycle detection: check if dependsOnTaskId already transitively depends on taskId
    const boardTasks = await this.taskRepo.find({
      where: { boardId },
      select: { id: true },
    });
    const boardTaskIds = boardTasks.map((t) => t.id);
    const allDeps =
      boardTaskIds.length > 0
        ? await this.taskDependencyRepo.find({
            where: { taskId: In(boardTaskIds) },
          })
        : [];

    const adj = new Map<string, string[]>();
    for (const dep of allDeps) {
      const list = adj.get(dep.taskId) ?? [];
      list.push(dep.dependsOnTaskId);
      adj.set(dep.taskId, list);
    }

    const queue = [dto.dependsOnTaskId];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current === taskId) {
        throw new BadRequestException(
          'Circular dependency detected: adding this dependency would create a cycle',
        );
      }
      if (visited.has(current)) continue;
      visited.add(current);
      for (const next of adj.get(current) ?? []) {
        if (!visited.has(next)) queue.push(next);
      }
    }

    const dependency = this.taskDependencyRepo.create({
      taskId,
      dependsOnTaskId: dto.dependsOnTaskId,
    });
    await this.taskDependencyRepo.save(dependency);

    return this.formatTask(await this.findTask(taskId));
  }

  async removeTaskDependency(
    projectId: string,
    boardId: string,
    taskId: string,
    dependsOnTaskId: string,
    userId: string,
  ) {
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    await this.taskDependencyRepo.delete({
      taskId,
      dependsOnTaskId,
    });

    return this.formatTask(await this.findTask(taskId));
  }

  // --- Formatting ---

  private async formatTask(task: Task) {
    const [assignees, labels, dependencies, subtasks] = await Promise.all([
      this.taskAssigneeRepo.find({ where: { taskId: task.id } }),
      this.taskLabelAssignmentRepo.find({ where: { taskId: task.id } }),
      this.taskDependencyRepo.find({ where: { taskId: task.id } }),
      this.taskRepo.find({
        where: { parentTaskId: task.id },
        order: { position: 'ASC', createdAt: 'ASC' },
      }),
    ]);

    const assigneeUserIds = assignees.map((a) => a.userId);
    const assigneeUsers =
      assigneeUserIds.length > 0
        ? await this.userRepo.findBy({ id: In(assigneeUserIds) })
        : [];

    const labelIds = labels.map((l) => l.labelId);
    const labelEntities =
      labelIds.length > 0
        ? await this.taskLabelRepo.findBy({ id: In(labelIds) })
        : [];

    return {
      id: task.id,
      projectId: task.projectId,
      boardId: task.boardId,
      boardColumnId: task.boardColumnId,
      parentTaskId: task.parentTaskId,
      title: task.title,
      description: task.description,
      priority: task.priority,
      startDate: task.startDate,
      dueDate: task.dueDate,
      position: task.position,
      estimateMinutes: task.estimateMinutes,
      completedAt: task.completedAt,
      createdById: task.createdById,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
      assignees: assigneeUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
      })),
      labels: labelEntities.map((l) => ({
        id: l.id,
        name: l.name,
        color: l.color,
      })),
      dependencies: dependencies.map((d) => ({
        id: d.id,
        dependsOnTaskId: d.dependsOnTaskId,
        type: d.type,
      })),
      subtasks: subtasks.map((s) => ({
        id: s.id,
        title: s.title,
        priority: s.priority,
        boardColumnId: s.boardColumnId,
        position: s.position,
      })),
    };
  }
}
