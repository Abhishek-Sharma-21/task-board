import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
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
  Organization,
  WorkspaceType,
} from '../organizations/entities/organization.entity.js';
import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';
import {
  ProjectMember,
  ProjectRole,
} from '../projects/entities/project-member.entity.js';
import {
  ProjectAccessService,
  type ProjectTaskPermission,
} from '../projects/project-access.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { UpdateTaskDto } from './dto/update-task.dto.js';
import { MoveTaskDto } from './dto/move-task.dto.js';
import { AssignTaskDto } from './dto/assign-task.dto.js';
import { CreateTaskLabelDto } from './dto/create-task-label.dto.js';
import { UpdateTaskLabelDto } from './dto/update-task-label.dto.js';
import { AssignTaskLabelsDto } from './dto/assign-task-labels.dto.js';
import { AddTaskDependencyDto } from './dto/add-task-dependency.dto.js';
import { NotificationCategory } from '../notifications/notification.constants.js';
import {
  buildTaskActionUrl,
  extractMentionedUserIds,
} from '../notifications/mentions.util.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { BoardsService } from '../boards/boards.service.js';

function parsePositiveInt(value: unknown, fallback: number, max = 100): number {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(max, parsed);
}

function paginateArray<T>(items: T[], page: number, limit: number) {
  const total = items.length;
  return {
    data: items.slice((page - 1) * limit, page * limit),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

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

    @Optional()
    private readonly notificationsService?: NotificationsService,

    @Optional()
    private readonly projectAccessService?: ProjectAccessService,

    @Optional()
    @InjectRepository(Organization)
    private readonly orgRepo?: Repository<Organization>,

    @Optional()
    private readonly boardsService?: BoardsService,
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

  private computeEstimateMinutesFromDates(
    startDate: Date | null,
    dueDate: Date | null,
  ): number | null {
    if (!startDate || !dueDate || dueDate < startDate) {
      return null;
    }
    const startMs = Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth(),
      startDate.getUTCDate(),
    );
    const dueMs = Date.UTC(
      dueDate.getUTCFullYear(),
      dueDate.getUTCMonth(),
      dueDate.getUTCDate(),
    );
    const diffDays = Math.round((dueMs - startMs) / 86_400_000);
    return Math.max(1, diffDays) * 1440;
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

  private async resolveProjectWriteAccess(
    projectId: string,
    userId: string,
    permission: ProjectTaskPermission = 'canEdit',
  ): Promise<Project> {
    if (this.projectAccessService) {
      const ctx = await this.projectAccessService.assertCanWriteTasks(
        projectId,
        userId,
        permission,
      );
      return ctx.project;
    }
    const project = await this.findProject(projectId);
    await this.checkProjectWriteAccess(project, userId);
    return project;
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
    permission: ProjectTaskPermission = 'canEdit',
  ): Promise<void> {
    if (this.projectAccessService) {
      await this.projectAccessService.assertCanWriteTasks(
        project.id,
        userId,
        permission,
      );
      return;
    }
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

  /** Combined bootstrap payload for opening a project board page in a single HTTP request. */
  async getProjectBoardWorkspace(
    projectId: string,
    userId: string,
    preferredBoardId?: string,
  ) {
    let project: Project;
    let organizationMeta: {
      id: string;
      name: string;
      description: string | null;
      workspaceType: WorkspaceType;
      ownerId: string;
      role: OrganizationRole;
      createdAt: Date;
      updatedAt: Date;
    } | null = null;

    if (this.projectAccessService) {
      const ctx = await this.projectAccessService.assertCanReadProject(
        projectId,
        userId,
      );
      project = ctx.project;
      organizationMeta = {
        id: ctx.organization.id,
        name: ctx.organization.name,
        description: ctx.organization.description,
        workspaceType: ctx.organization.workspaceType,
        ownerId: ctx.organization.ownerId,
        role:
          ctx.orgMembership?.role ??
          (ctx.isPersonalOwner ? OrganizationRole.OWNER : OrganizationRole.MEMBER),
        createdAt: ctx.organization.createdAt,
        updatedAt: ctx.organization.updatedAt,
      };
    } else {
      project = await this.findProject(projectId);
      await this.checkProjectReadAccess(project, userId);
    }

    const [boards, rawMembers, labels] = await Promise.all([
      this.boardsService
        ? this.boardsService.getBoardsForResolvedProject(project, userId)
        : this.boardRepo.find({
            where: { projectId },
            order: { position: 'ASC', createdAt: 'DESC' },
          }),
      this.projectMemberRepo.find({
        where: { projectId },
        relations: { user: true },
        order: { joinedAt: 'DESC' },
        take: 100,
      }),
      this.taskLabelRepo.find({
        where: { projectId },
        order: { name: 'ASC' },
      }),
    ]);

    const selectedBoard =
      (preferredBoardId
        ? boards.find((b) => b.id === preferredBoardId)
        : undefined) ??
      boards.find((b) => b.isDefault) ??
      boards[0] ??
      null;

    const rawTasks = selectedBoard
      ? await this.taskRepo.find({
          where: { boardId: selectedBoard.id },
          order: { position: 'ASC', createdAt: 'DESC' },
        })
      : [];

    const tasks = await this.formatTasks(rawTasks);

    return {
      project: {
        ...project,
        workspaceType: organizationMeta?.workspaceType,
      },
      organization: organizationMeta,
      boards,
      selectedBoardId: selectedBoard?.id ?? null,
      tasks,
      labels: labels.map((l) => ({
        id: l.id,
        name: l.name,
        color: l.color,
      })),
      members: rawMembers
        .filter((m) => Boolean(m.user))
        .map((m) => ({
          id: m.id,
          projectId: m.projectId,
          userId: m.userId,
          role: m.role,
          canRead: m.canRead,
          canCreate: m.canCreate,
          canEdit: m.canEdit,
          canDelete: m.canDelete,
          joinedAt: m.joinedAt,
          user: {
            id: m.user.id,
            name: m.user.name,
            email: m.user.email,
          },
        })),
    };
  }

  /** Read-only board and column lookup for validating an AI task draft. */
  async getTaskDraftBoardOptions(projectId: string, userId: string) {
    await this.resolveProjectWriteAccess(projectId, userId, 'canCreate');

    const boards = await this.boardRepo.find({
      where: { projectId },
      order: { position: 'ASC', createdAt: 'DESC' },
    });
    if (boards.length === 0) return [];

    const columns = await this.boardColumnRepo.find({
      where: { boardId: In(boards.map((board) => board.id)) },
      order: { position: 'ASC' },
    });

    return boards.map((board) => ({
      id: board.id,
      name: board.name,
      isDefault: board.isDefault,
      columns: columns
        .filter((column) => column.boardId === board.id)
        .map((column) => ({
          id: column.id,
          name: column.name,
          type: column.type,
        })),
    }));
  }

  /** Resolve an exact project name to projects the user is allowed to edit. */
  async findWritableProjectsByName(
    projectName: string,
    userId: string,
    organizationId?: string,
  ) {
    const normalizedName = projectName.trim().toLowerCase();
    if (!normalizedName) return [];

    let candidates: Project[];
    if (typeof this.projectRepo.createQueryBuilder === 'function') {
      const query = this.projectRepo
        .createQueryBuilder('project')
        .where('LOWER(project.name) = :projectName', {
          projectName: normalizedName,
        });
      if (organizationId) {
        query.andWhere('project.organizationId = :organizationId', {
          organizationId,
        });
      }
      candidates = await query.take(25).getMany();
    } else {
      candidates = await this.projectRepo.find({
        ...(organizationId ? { where: { organizationId } } : {}),
        take: 500,
      });
      candidates = candidates.filter(
        (project) => project.name.trim().toLowerCase() === normalizedName,
      );
    }

    const writableProjects: Array<{
      id: string;
      name: string;
      organizationId: string;
    }> = [];
    let accessDenied: ForbiddenException | null = null;
    const accessCheckBatchSize = 5;
    for (let offset = 0; offset < candidates.length; offset += accessCheckBatchSize) {
      const batch = await Promise.all(
        candidates
          .slice(offset, offset + accessCheckBatchSize)
          .map(async (project) => {
            try {
              const writableProject = await this.resolveProjectWriteAccess(
                project.id,
                userId,
                'canCreate',
              );
              return {
                id: writableProject.id,
                name: writableProject.name,
                organizationId: writableProject.organizationId,
              };
            } catch (error) {
              if (error instanceof ForbiddenException) {
                accessDenied ??= error;
                return null;
              }
              if (error instanceof NotFoundException) {
                return null;
              }
              throw error;
            }
          }),
      );
      writableProjects.push(
        ...batch.filter(
          (project): project is NonNullable<typeof project> => project !== null,
        ),
      );
    }

    if (writableProjects.length === 0 && accessDenied) {
      throw accessDenied;
    }

    return writableProjects;
  }

  // --- Cross-project tasks & workspace dashboard for current user ---

  private async fetchFilteredOrgMemberships(
    userId: string,
    filter?: { organizationId?: string; workspaceType?: WorkspaceType },
  ): Promise<OrganizationMember[]> {
    if (typeof this.organizationMemberRepo.createQueryBuilder === 'function') {
      const qb = this.organizationMemberRepo
        .createQueryBuilder('om')
        .innerJoinAndSelect('om.organization', 'organization')
        .where('om.userId = :userId', { userId })
        .orderBy('om.joinedAt', 'DESC');

      if (filter?.organizationId) {
        qb.andWhere('om.organizationId = :organizationId', {
          organizationId: filter.organizationId,
        });
      }
      if (filter?.workspaceType) {
        qb.andWhere('organization.workspaceType = :workspaceType', {
          workspaceType: filter.workspaceType,
        });
      }

      const orgMemberships = await qb.getMany();
      if (filter?.organizationId && orgMemberships.length === 0) {
        throw new ForbiddenException('You do not have access to this workspace');
      }
      return orgMemberships;
    }

    const allOrgMemberships = await this.organizationMemberRepo.find({
      where: { userId },
      relations: { organization: true },
      order: { joinedAt: 'DESC' },
    });

    const orgMemberships = allOrgMemberships.filter((m) => {
      if (!m.organization) return false;
      if (filter?.organizationId && m.organizationId !== filter.organizationId) {
        return false;
      }
      if (
        filter?.workspaceType &&
        m.organization.workspaceType &&
        m.organization.workspaceType !== filter.workspaceType
      ) {
        return false;
      }
      return true;
    });

    if (filter?.organizationId && orgMemberships.length === 0) {
      throw new ForbiddenException('You do not have access to this workspace');
    }

    return orgMemberships;
  }

  private async fetchAccessibleProjects(
    userId: string,
    orgMemberships: OrganizationMember[],
  ): Promise<{ projects: Project[]; userProjectMemberships: ProjectMember[] }> {
    const orgIds = orgMemberships.map((m) => m.organizationId);
    const adminOrgIdList = orgMemberships
      .filter((m) =>
        [OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(m.role),
      )
      .map((m) => m.organizationId);

    if (typeof this.projectRepo.createQueryBuilder === 'function') {
      const qb = this.projectRepo
        .createQueryBuilder('project')
        .where('project.organizationId IN (:...orgIds)', { orgIds })
        .orderBy('project.updatedAt', 'DESC');

      if (adminOrgIdList.length === 0) {
        qb.innerJoin(
          ProjectMember,
          'pm',
          'pm.projectId = project.id AND pm.userId = :userId',
          { userId },
        );
      } else if (adminOrgIdList.length < orgIds.length) {
        qb.leftJoin(
          ProjectMember,
          'pm',
          'pm.projectId = project.id AND pm.userId = :userId',
          { userId },
        ).andWhere(
          '(project.organizationId IN (:...adminOrgIdList) OR pm.id IS NOT NULL)',
          { adminOrgIdList },
        );
      }

      const projects = await qb.getMany();
      return { projects, userProjectMemberships: [] };
    }

    const [allProjects, userProjectMemberships] = await Promise.all([
      this.projectRepo.find({
        where: { organizationId: In(orgIds) },
        order: { updatedAt: 'DESC' },
      }),
      this.projectMemberRepo?.find?.({
        where: { userId },
        relations: { project: { organization: true } },
      }) ?? Promise.resolve([]),
    ]);

    const adminOrgIds = new Set(adminOrgIdList);
    const assignedProjectIds = new Set(
      userProjectMemberships.map((pm) => pm.projectId),
    );

    const projects =
      userProjectMemberships.length > 0 ||
      allProjects.some((p) => !adminOrgIds.has(p.organizationId))
        ? allProjects.filter(
            (p) => adminOrgIds.has(p.organizationId) || assignedProjectIds.has(p.id),
          )
        : allProjects;

    return { projects, userProjectMemberships };
  }

  private async loadWorkspaceOverviewData(
    userId: string,
    filter?: { organizationId?: string; workspaceType?: WorkspaceType },
    options?: {
      withCounts?: boolean;
      onlyPersonalOrAssigned?: boolean;
      skipTasksLoad?: boolean;
    },
  ) {
    const orgMemberships = await this.fetchFilteredOrgMemberships(userId, filter);

    if (orgMemberships.length === 0) {
      return {
        orgMemberships: [],
        userProjectMemberships: [] as ProjectMember[],
        projects: [] as Project[],
        boards: [] as Board[],
        columns: [] as BoardColumn[],
        tasks: [] as Task[],
        columnCountByBoard: new Map<string, number>(),
        taskCountByBoard: new Map<string, number>(),
        doneCountByBoard: new Map<string, number>(),
      };
    }

    const { projects, userProjectMemberships } =
      await this.fetchAccessibleProjects(userId, orgMemberships);

    if (projects.length === 0) {
      return {
        orgMemberships,
        userProjectMemberships,
        projects: [] as Project[],
        boards: [] as Board[],
        columns: [] as BoardColumn[],
        tasks: [] as Task[],
        columnCountByBoard: new Map<string, number>(),
        taskCountByBoard: new Map<string, number>(),
        doneCountByBoard: new Map<string, number>(),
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
        userProjectMemberships,
        projects,
        boards: [] as Board[],
        columns: [] as BoardColumn[],
        tasks: [] as Task[],
        columnCountByBoard: new Map<string, number>(),
        taskCountByBoard: new Map<string, number>(),
        doneCountByBoard: new Map<string, number>(),
      };
    }

    const boardIds = boards.map((b) => b.id);
    const personalOrgIds = new Set(
      orgMemberships
        .filter((m) => m.organization?.workspaceType === WorkspaceType.PERSONAL)
        .map((m) => m.organizationId),
    );
    const personalProjectIds = projects
      .filter((p) => personalOrgIds.has(p.organizationId))
      .map((p) => p.id);

    const useSqlTaskFilter =
      Boolean(options?.onlyPersonalOrAssigned) &&
      typeof this.taskRepo.createQueryBuilder === 'function';

    const tasksPromise: Promise<Task[]> = options?.skipTasksLoad
      ? Promise.resolve([])
      : useSqlTaskFilter
        ? (() => {
            const qb = this.taskRepo
              .createQueryBuilder('task')
              .where('task.boardId IN (:...boardIds)', { boardIds })
              .orderBy('task.updatedAt', 'DESC');

            const assignedSubQuery = qb
              .subQuery()
              .select('1')
              .from(TaskAssignee, 'ta')
              .where('ta.taskId = task.id')
              .andWhere('ta.userId = :userId')
              .getQuery();

            if (personalProjectIds.length > 0) {
              qb.andWhere(
                `(task.projectId IN (:...personalProjectIds) OR EXISTS ${assignedSubQuery})`,
                { personalProjectIds, userId },
              );
            } else {
              qb.andWhere(`EXISTS ${assignedSubQuery}`, { userId });
            }

            return qb.getMany();
          })()
        : this.taskRepo.find({
            where: { boardId: In(boardIds) },
            order: { updatedAt: 'DESC' },
          });

    const columnsPromise =
      typeof this.boardColumnRepo.createQueryBuilder === 'function'
        ? this.boardColumnRepo
            .createQueryBuilder('col')
            .select(['col.id', 'col.boardId', 'col.name', 'col.type'])
            .where('col.boardId IN (:...boardIds)', { boardIds })
            .getMany()
        : this.boardColumnRepo.find({
            where: { boardId: In(boardIds) },
          });

    const useSqlCounts =
      Boolean(options?.withCounts) &&
      typeof this.boardColumnRepo.createQueryBuilder === 'function' &&
      typeof this.taskRepo.createQueryBuilder === 'function';

    const colCountsPromise: Promise<Array<{ boardId: string; columnCount: string | number }>> =
      useSqlCounts
        ? this.boardColumnRepo
            .createQueryBuilder('col')
            .select('col.boardId', 'boardId')
            .addSelect('COUNT(*)', 'columnCount')
            .where('col.boardId IN (:...boardIds)', { boardIds })
            .groupBy('col.boardId')
            .getRawMany()
        : Promise.resolve([]);

    const taskCountsPromise: Promise<
      Array<{ boardId: string; taskCount: string | number; doneCount: string | number }>
    > = useSqlCounts
      ? this.taskRepo
          .createQueryBuilder('task')
          .innerJoin(BoardColumn, 'col', 'col.id = task.boardColumnId')
          .select('task.boardId', 'boardId')
          .addSelect('COUNT(*)', 'taskCount')
          .addSelect(
            'COALESCE(SUM(CASE WHEN col.type = :doneType THEN 1 ELSE 0 END), 0)',
            'doneCount',
          )
          .where('task.boardId IN (:...boardIds)', {
            boardIds,
            doneType: BoardColumnType.DONE,
          })
          .groupBy('task.boardId')
          .getRawMany()
      : Promise.resolve([]);

    const [columns, tasks, colCountRows, taskCountRows] = await Promise.all([
      columnsPromise,
      tasksPromise,
      colCountsPromise,
      taskCountsPromise,
    ]);

    const columnCountByBoard = new Map<string, number>();
    const taskCountByBoard = new Map<string, number>();
    const doneCountByBoard = new Map<string, number>();

    if (useSqlCounts) {
      for (const row of colCountRows) {
        columnCountByBoard.set(row.boardId, Number(row.columnCount) || 0);
      }
      for (const row of taskCountRows) {
        taskCountByBoard.set(row.boardId, Number(row.taskCount) || 0);
        doneCountByBoard.set(row.boardId, Number(row.doneCount) || 0);
      }
    } else if (options?.withCounts) {
      const colTypeMap = new Map(columns.map((c) => [c.id, c.type]));
      for (const column of columns) {
        columnCountByBoard.set(
          column.boardId,
          (columnCountByBoard.get(column.boardId) ?? 0) + 1,
        );
      }
      for (const task of tasks) {
        taskCountByBoard.set(
          task.boardId,
          (taskCountByBoard.get(task.boardId) ?? 0) + 1,
        );
        if (colTypeMap.get(task.boardColumnId) === BoardColumnType.DONE) {
          doneCountByBoard.set(
            task.boardId,
            (doneCountByBoard.get(task.boardId) ?? 0) + 1,
          );
        }
      }
    }

    return {
      orgMemberships,
      userProjectMemberships,
      projects,
      boards,
      columns,
      tasks,
      columnCountByBoard,
      taskCountByBoard,
      doneCountByBoard,
    };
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

    const formatted = await this.formatTasks(tasks);
    return formatted.map((task) => {
      const project = projectMap.get(task.projectId);
      const org = project ? orgMap.get(project.organizationId) : undefined;
      const board = boardMap.get(task.boardId);
      const column = columnMap.get(task.boardColumnId);
      return {
        ...task,
        organizationId: project?.organizationId ?? '',
        organizationName: org?.name ?? 'Organization',
        workspaceType: org?.workspaceType ?? WorkspaceType.ORGANIZATION,
        projectName: project?.name ?? 'Project',
        boardName: board?.name ?? 'Board',
        columnName: column?.name ?? 'Column',
        columnType: column?.type ?? BoardColumnType.CUSTOM,
      };
    });
  }

  private async queryWorkspaceTasks(params: {
    userId: string;
    orgMemberships: OrganizationMember[];
    projects: Project[];
    boards: Board[];
    boardIds: string[];
    page?: number;
    limit?: number;
    search?: string;
    priority?: TaskPriority;
    status?: BoardColumnType;
    scheduled?: 'scheduled' | 'unscheduled';
    assignedToMeOnly?: boolean;
    overdueOnly?: boolean;
    scopeClause?: 'MY_SPACE_ALL' | 'MY_SPACE_PRIVATE' | 'MY_SPACE_ASSIGNED';
    personalProjectIds?: string[];
    orgBoardIds?: string[];
  }): Promise<{ tasks: Task[]; total: number }> {
    const {
      userId,
      orgMemberships,
      projects,
      boards,
      boardIds,
      page,
      limit,
      search,
      priority,
      status,
      scheduled,
      assignedToMeOnly,
      overdueOnly,
      scopeClause,
      personalProjectIds = [],
      orgBoardIds = [],
    } = params;

    if (boardIds.length === 0) {
      return { tasks: [], total: 0 };
    }

    if (scopeClause === 'MY_SPACE_PRIVATE' && personalProjectIds.length === 0) {
      return { tasks: [], total: 0 };
    }
    if (scopeClause === 'MY_SPACE_ASSIGNED' && orgBoardIds.length === 0) {
      return { tasks: [], total: 0 };
    }

    const qb = this.taskRepo
      .createQueryBuilder('task')
      .innerJoin(BoardColumn, 'col', 'col.id = task.boardColumnId')
      .where('task.boardId IN (:...boardIds)', { boardIds })
      .orderBy('task.updatedAt', 'DESC');

    const assignedSubQuery = qb
      .subQuery()
      .select('1')
      .from(TaskAssignee, 'ta')
      .where('ta.taskId = task.id')
      .andWhere('ta.userId = :userId')
      .getQuery();

    if (scopeClause === 'MY_SPACE_PRIVATE') {
      qb.andWhere('task.projectId IN (:...personalProjectIds)', {
        personalProjectIds,
      });
    } else if (scopeClause === 'MY_SPACE_ASSIGNED') {
      qb.andWhere(`task.boardId IN (:...orgBoardIds) AND EXISTS ${assignedSubQuery}`, {
        orgBoardIds,
        userId,
      });
    } else if (scopeClause === 'MY_SPACE_ALL') {
      if (personalProjectIds.length > 0 && orgBoardIds.length > 0) {
        qb.andWhere(
          `(task.projectId IN (:...personalProjectIds) OR (task.boardId IN (:...orgBoardIds) AND EXISTS ${assignedSubQuery}))`,
          { personalProjectIds, orgBoardIds, userId },
        );
      } else if (personalProjectIds.length > 0) {
        qb.andWhere('task.projectId IN (:...personalProjectIds)', {
          personalProjectIds,
        });
      } else if (orgBoardIds.length > 0) {
        qb.andWhere(`task.boardId IN (:...orgBoardIds) AND EXISTS ${assignedSubQuery}`, {
          orgBoardIds,
          userId,
        });
      } else {
        return { tasks: [], total: 0 };
      }
    }

    const trimmedSearch = search?.trim();
    if (trimmedSearch) {
      const qLower = trimmedSearch.toLowerCase();
      const orgNameById = new Map(
        orgMemberships.map((m) => [m.organizationId, m.organization?.name ?? '']),
      );
      const matchingProjectIds = projects
        .filter(
          (p) =>
            p.name.toLowerCase().includes(qLower) ||
            (orgNameById.get(p.organizationId) ?? '').toLowerCase().includes(qLower),
        )
        .map((p) => p.id);
      const matchingBoardIds = boards
        .filter((b) => b.name.toLowerCase().includes(qLower))
        .map((b) => b.id);

      const searchClauses = ['task.title ILIKE :searchTerm'];
      const searchParams: Record<string, unknown> = {
        searchTerm: `%${trimmedSearch}%`,
      };
      if (matchingProjectIds.length > 0) {
        searchClauses.push('task.projectId IN (:...matchingProjectIds)');
        searchParams.matchingProjectIds = matchingProjectIds;
      }
      if (matchingBoardIds.length > 0) {
        searchClauses.push('task.boardId IN (:...matchingBoardIds)');
        searchParams.matchingBoardIds = matchingBoardIds;
      }
      qb.andWhere(`(${searchClauses.join(' OR ')})`, searchParams);
    }

    if (priority) {
      qb.andWhere('task.priority = :priority', { priority });
    }
    if (status) {
      qb.andWhere('col.type = :colStatus', { colStatus: status });
    }
    if (scheduled === 'scheduled') {
      qb.andWhere('(task.startDate IS NOT NULL OR task.dueDate IS NOT NULL)');
    } else if (scheduled === 'unscheduled') {
      qb.andWhere('(task.startDate IS NULL AND task.dueDate IS NULL)');
    }
    if (assignedToMeOnly) {
      qb.andWhere(`EXISTS ${assignedSubQuery}`, { userId });
    }
    if (overdueOnly) {
      const todayIso = new Date().toISOString().slice(0, 10);
      qb.andWhere(
        'col.type != :doneType AND task.completedAt IS NULL AND task.dueDate IS NOT NULL AND task.dueDate < :todayIso',
        { doneType: BoardColumnType.DONE, todayIso },
      );
    }

    if (page !== undefined || limit !== undefined) {
      const safePage = parsePositiveInt(page, 1, 10000);
      const safeLimit = parsePositiveInt(limit, 10, 200);
      qb.skip((safePage - 1) * safeLimit).take(safeLimit);
      const [tasks, total] = await qb.getManyAndCount();
      return { tasks, total };
    }

    const tasks = await qb.getMany();
    return { tasks, total: tasks.length };
  }

  private async queryDashboardTaskStats(
    boardIds: string[],
    personalProjectIds: string[],
    userId: string,
  ) {
    if (boardIds.length === 0) {
      return {
        total: 0,
        completed: 0,
        overdue: 0,
        dueSoon: 0,
        assignedToMe: 0,
        orgTotal: 0,
        orgCompleted: 0,
        personalTotal: 0,
        personalCompleted: 0,
      };
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const soonIso = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const isPersonalCond =
      personalProjectIds.length > 0
        ? 'task.projectId IN (:...personalProjectIds)'
        : '1 = 0';

    const qb = this.taskRepo
      .createQueryBuilder('task')
      .innerJoin(BoardColumn, 'col', 'col.id = task.boardColumnId');

    const assignedSubQuery = qb
      .subQuery()
      .select('1')
      .from(TaskAssignee, 'ta')
      .where('ta.taskId = task.id')
      .andWhere('ta.userId = :userId')
      .getQuery();

    qb.select('COUNT(*)', 'total')
      .addSelect(
        'COALESCE(SUM(CASE WHEN col.type = :doneType THEN 1 ELSE 0 END), 0)',
        'completed',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN col.type != :doneType AND task.completedAt IS NULL AND task.dueDate IS NOT NULL AND task.dueDate < :todayIso THEN 1 ELSE 0 END), 0)',
        'overdue',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN col.type != :doneType AND task.dueDate IS NOT NULL AND task.dueDate >= :todayIso AND task.dueDate <= :soonIso THEN 1 ELSE 0 END), 0)',
        'dueSoon',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN EXISTS ${assignedSubQuery} THEN 1 ELSE 0 END), 0)`,
        'assignedToMe',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN NOT (${isPersonalCond}) THEN 1 ELSE 0 END), 0)`,
        'orgTotal',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN NOT (${isPersonalCond}) AND col.type = :doneType THEN 1 ELSE 0 END), 0)`,
        'orgCompleted',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN ${isPersonalCond} THEN 1 ELSE 0 END), 0)`,
        'personalTotal',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN ${isPersonalCond} AND col.type = :doneType THEN 1 ELSE 0 END), 0)`,
        'personalCompleted',
      )
      .where('task.boardId IN (:...boardIds)', {
        boardIds,
        doneType: BoardColumnType.DONE,
        todayIso,
        soonIso,
        userId,
        ...(personalProjectIds.length > 0 ? { personalProjectIds } : {}),
      });

    const raw = await qb.getRawOne<Record<string, string | number>>();
    return {
      total: Number(raw?.total) || 0,
      completed: Number(raw?.completed) || 0,
      overdue: Number(raw?.overdue) || 0,
      dueSoon: Number(raw?.dueSoon) || 0,
      assignedToMe: Number(raw?.assignedToMe) || 0,
      orgTotal: Number(raw?.orgTotal) || 0,
      orgCompleted: Number(raw?.orgCompleted) || 0,
      personalTotal: Number(raw?.personalTotal) || 0,
      personalCompleted: Number(raw?.personalCompleted) || 0,
    };
  }

  private async queryMySpaceStats(
    boardIds: string[],
    personalProjectIds: string[],
    orgBoardIds: string[],
    userId: string,
  ) {
    if (
      boardIds.length === 0 ||
      (personalProjectIds.length === 0 && orgBoardIds.length === 0)
    ) {
      return {
        totalPersonalTasks: 0,
        totalAssignedOrgTasks: 0,
        completedCount: 0,
        pendingCount: 0,
        overdueCount: 0,
        dueSoonCount: 0,
      };
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const soonIso = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const qb = this.taskRepo
      .createQueryBuilder('task')
      .innerJoin(BoardColumn, 'col', 'col.id = task.boardColumnId');

    const assignedSubQuery = qb
      .subQuery()
      .select('1')
      .from(TaskAssignee, 'ta')
      .where('ta.taskId = task.id')
      .andWhere('ta.userId = :userId')
      .getQuery();

    const personalCond =
      personalProjectIds.length > 0
        ? 'task.projectId IN (:...personalProjectIds)'
        : '1 = 0';
    const assignedOrgCond =
      orgBoardIds.length > 0
        ? `(task.boardId IN (:...orgBoardIds) AND EXISTS ${assignedSubQuery})`
        : '1 = 0';

    qb.select(
      `COALESCE(SUM(CASE WHEN ${personalCond} THEN 1 ELSE 0 END), 0)`,
      'totalPersonalTasks',
    )
      .addSelect(
        `COALESCE(SUM(CASE WHEN ${assignedOrgCond} THEN 1 ELSE 0 END), 0)`,
        'totalAssignedOrgTasks',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN col.type = :doneType THEN 1 ELSE 0 END), 0)',
        'completedCount',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN col.type != :doneType AND task.completedAt IS NULL AND task.dueDate IS NOT NULL AND task.dueDate < :todayIso THEN 1 ELSE 0 END), 0)',
        'overdueCount',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN col.type != :doneType AND task.dueDate IS NOT NULL AND task.dueDate >= :todayIso AND task.dueDate <= :soonIso THEN 1 ELSE 0 END), 0)',
        'dueSoonCount',
      )
      .where('task.boardId IN (:...boardIds)', { boardIds })
      .andWhere(`(${personalCond} OR ${assignedOrgCond})`, {
        doneType: BoardColumnType.DONE,
        todayIso,
        soonIso,
        userId,
        ...(personalProjectIds.length > 0 ? { personalProjectIds } : {}),
        ...(orgBoardIds.length > 0 ? { orgBoardIds } : {}),
      });

    const raw = await qb.getRawOne<Record<string, string | number>>();
    const totalPersonalTasks = Number(raw?.totalPersonalTasks) || 0;
    const totalAssignedOrgTasks = Number(raw?.totalAssignedOrgTasks) || 0;
    const completedCount = Number(raw?.completedCount) || 0;
    const totalTracked = totalPersonalTasks + totalAssignedOrgTasks;
    return {
      totalPersonalTasks,
      totalAssignedOrgTasks,
      completedCount,
      pendingCount: Math.max(0, totalTracked - completedCount),
      overdueCount: Number(raw?.overdueCount) || 0,
      dueSoonCount: Number(raw?.dueSoonCount) || 0,
    };
  }

  async getMyTasks(
    userId: string,
    filter?: {
      organizationId?: string;
      workspaceType?: WorkspaceType;
      page?: number;
      limit?: number;
      search?: string;
      priority?: TaskPriority;
      status?: BoardColumnType;
      scheduled?: 'scheduled' | 'unscheduled';
    },
  ) {
    const hasPagination =
      filter?.page !== undefined || filter?.limit !== undefined;
    const hasSqlFilters = Boolean(
      hasPagination ||
        filter?.search?.trim() ||
        filter?.priority ||
        filter?.status ||
        filter?.scheduled,
    );
    const canSqlFilter =
      hasSqlFilters && typeof this.taskRepo.createQueryBuilder === 'function';

    const { orgMemberships, projects, boards, columns, tasks } =
      await this.loadWorkspaceOverviewData(userId, filter, {
        skipTasksLoad: canSqlFilter,
      });

    if (canSqlFilter) {
      const boardIds = boards.map((b) => b.id);
      const { tasks: filteredTasks, total } = await this.queryWorkspaceTasks({
        userId,
        orgMemberships,
        projects,
        boards,
        boardIds,
        page: filter?.page,
        limit: filter?.limit,
        search: filter?.search,
        priority: filter?.priority,
        status: filter?.status,
        scheduled: filter?.scheduled,
      });
      const enriched = await this.enrichTasksWithContext(
        filteredTasks,
        orgMemberships,
        projects,
        boards,
        columns,
      );
      if (hasPagination) {
        const safePage = parsePositiveInt(filter?.page, 1, 10000);
        const safeLimit = parsePositiveInt(filter?.limit, 10, 200);
        return {
          data: enriched,
          pagination: {
            total,
            page: safePage,
            limit: safeLimit,
            totalPages: Math.max(1, Math.ceil(total / safeLimit)),
          },
        };
      }
      return enriched;
    }

    const enrichedAll = await this.enrichTasksWithContext(
      tasks,
      orgMemberships,
      projects,
      boards,
      columns,
    );

    const filtered = enrichedAll.filter((t) => {
      if (filter?.priority && t.priority !== filter.priority) return false;
      if (filter?.status && t.columnType !== filter.status) return false;
      if (filter?.scheduled === 'scheduled' && !t.startDate && !t.dueDate) {
        return false;
      }
      if (filter?.scheduled === 'unscheduled' && (t.startDate || t.dueDate)) {
        return false;
      }
      if (filter?.search?.trim()) {
        const q = filter.search.trim().toLowerCase();
        const matches =
          t.title.toLowerCase().includes(q) ||
          t.projectName.toLowerCase().includes(q) ||
          t.boardName.toLowerCase().includes(q) ||
          t.organizationName.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });

    if (hasPagination) {
      const safePage = parsePositiveInt(filter?.page, 1, 10000);
      const safeLimit = parsePositiveInt(filter?.limit, 10, 200);
      return paginateArray(filtered, safePage, safeLimit);
    }

    return filtered;
  }

  async getDashboardOverview(
    userId: string,
    filter?: {
      organizationId?: string;
      workspaceType?: WorkspaceType;
      orgPage?: number;
      orgLimit?: number;
      projectPage?: number;
      projectLimit?: number;
      boardPage?: number;
      boardLimit?: number;
      taskPage?: number;
      taskLimit?: number;
      search?: string;
      stageFilter?: BoardColumnType;
      priority?: TaskPriority;
      assignedToMeOnly?: boolean;
      overdueOnly?: boolean;
    },
  ) {
    const hasPagination =
      filter?.orgPage !== undefined ||
      filter?.orgLimit !== undefined ||
      filter?.projectPage !== undefined ||
      filter?.projectLimit !== undefined ||
      filter?.boardPage !== undefined ||
      filter?.boardLimit !== undefined ||
      filter?.taskPage !== undefined ||
      filter?.taskLimit !== undefined;
    const canSqlTaskQuery =
      hasPagination && typeof this.taskRepo.createQueryBuilder === 'function';

    const {
      orgMemberships,
      projects,
      boards,
      columns,
      tasks,
      columnCountByBoard,
      taskCountByBoard,
      doneCountByBoard,
    } = await this.loadWorkspaceOverviewData(userId, filter, {
      withCounts: true,
      skipTasksLoad: canSqlTaskQuery,
    });

    const orgMap = new Map(
      orgMemberships.map((m) => [m.organizationId, m.organization]),
    );
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    const projectCountByOrg = new Map<string, number>();
    const boardCountByOrg = new Map<string, number>();
    const taskCountByOrg = new Map<string, number>();
    const boardCountByProject = new Map<string, number>();
    const taskCountByProject = new Map<string, number>();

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
      const boardTasks = taskCountByBoard.get(board.id) ?? 0;
      taskCountByProject.set(
        board.projectId,
        (taskCountByProject.get(board.projectId) ?? 0) + boardTasks,
      );
      const project = projectMap.get(board.projectId);
      if (project) {
        boardCountByOrg.set(
          project.organizationId,
          (boardCountByOrg.get(project.organizationId) ?? 0) + 1,
        );
        taskCountByOrg.set(
          project.organizationId,
          (taskCountByOrg.get(project.organizationId) ?? 0) + boardTasks,
        );
      }
    }

    const mappedOrgs = orgMemberships
      .filter((m) => Boolean(m.organization))
      .map((m) => ({
        id: m.organization.id,
        name: m.organization.name,
        description: m.organization.description,
        workspaceType: m.organization.workspaceType,
        role: m.role,
        joinedAt: m.joinedAt,
        projectCount: projectCountByOrg.get(m.organization.id) ?? 0,
        boardCount: boardCountByOrg.get(m.organization.id) ?? 0,
        taskCount: taskCountByOrg.get(m.organization.id) ?? 0,
      }));

    const mappedProjects = projects.map((project) => ({
      id: project.id,
      organizationId: project.organizationId,
      organizationName:
        orgMap.get(project.organizationId)?.name ?? 'Organization',
      workspaceType:
        orgMap.get(project.organizationId)?.workspaceType ??
        WorkspaceType.ORGANIZATION,
      name: project.name,
      description: project.description,
      status: project.status,
      priority: project.priority,
      startDate: project.startDate,
      dueDate: project.dueDate,
      archivedAt: project.archivedAt,
      boardCount: boardCountByProject.get(project.id) ?? 0,
      taskCount: taskCountByProject.get(project.id) ?? 0,
    }));

    const mappedBoards = boards.map((board) => {
      const project = projectMap.get(board.projectId);
      const orgId = project?.organizationId ?? '';
      return {
        id: board.id,
        projectId: board.projectId,
        projectName: project?.name ?? 'Project',
        organizationId: orgId,
        organizationName:
          (orgId ? orgMap.get(orgId)?.name : undefined) ?? 'Organization',
        workspaceType:
          (orgId ? orgMap.get(orgId)?.workspaceType : undefined) ??
          WorkspaceType.ORGANIZATION,
        name: board.name,
        description: board.description,
        isDefault: board.isDefault,
        position: board.position,
        columnCount: columnCountByBoard.get(board.id) ?? 0,
        taskCount: taskCountByBoard.get(board.id) ?? 0,
        doneCount: doneCountByBoard.get(board.id) ?? 0,
      };
    });

    if (!hasPagination) {
      const enrichedTasks = await this.enrichTasksWithContext(
        tasks,
        orgMemberships,
        projects,
        boards,
        columns,
      );
      return {
        organizations: mappedOrgs,
        projects: mappedProjects,
        boards: mappedBoards,
        tasks: enrichedTasks,
      };
    }

    const q = filter?.search?.trim().toLowerCase() ?? '';
    const filteredOrgs = q
      ? mappedOrgs.filter(
          (o) =>
            o.name.toLowerCase().includes(q) ||
            (o.description ?? '').toLowerCase().includes(q) ||
            o.role.toLowerCase().includes(q),
        )
      : mappedOrgs;
    const filteredProjects = q
      ? mappedProjects.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.organizationName.toLowerCase().includes(q) ||
            (p.description ?? '').toLowerCase().includes(q),
        )
      : mappedProjects;
    const filteredBoards = q
      ? mappedBoards.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.projectName.toLowerCase().includes(q) ||
            b.organizationName.toLowerCase().includes(q) ||
            (b.description ?? '').toLowerCase().includes(q),
        )
      : mappedBoards;

    const boardIds = boards.map((b) => b.id);
    const personalOrgIds = new Set(
      orgMemberships
        .filter((m) => m.organization?.workspaceType === WorkspaceType.PERSONAL)
        .map((m) => m.organizationId),
    );
    const personalProjectIds = projects
      .filter((p) => personalOrgIds.has(p.organizationId))
      .map((p) => p.id);

    const taskPage = parsePositiveInt(filter?.taskPage, 1, 10000);
    const taskLimit = parsePositiveInt(filter?.taskLimit, 10, 200);

    let pagedTasks: Awaited<ReturnType<TasksService['enrichTasksWithContext']>>;
    let tasksPagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
    let taskStats: Awaited<ReturnType<TasksService['queryDashboardTaskStats']>>;

    if (canSqlTaskQuery) {
      const [{ tasks: rawPageTasks, total }, computedStats] = await Promise.all([
        this.queryWorkspaceTasks({
          userId,
          orgMemberships,
          projects,
          boards,
          boardIds,
          page: taskPage,
          limit: taskLimit,
          search: filter?.search,
          priority: filter?.priority,
          status: filter?.stageFilter,
          assignedToMeOnly: filter?.assignedToMeOnly,
          overdueOnly: filter?.overdueOnly,
        }),
        this.queryDashboardTaskStats(boardIds, personalProjectIds, userId),
      ]);
      pagedTasks = await this.enrichTasksWithContext(
        rawPageTasks,
        orgMemberships,
        projects,
        boards,
        columns,
      );
      tasksPagination = {
        total,
        page: taskPage,
        limit: taskLimit,
        totalPages: Math.max(1, Math.ceil(total / taskLimit)),
      };
      taskStats = computedStats;
    } else {
      const enrichedAll = await this.enrichTasksWithContext(
        tasks,
        orgMemberships,
        projects,
        boards,
        columns,
      );
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const now = Date.now();
      const threeDaysMs = 3 * 24 * 60 * 60 * 1000;

      const isOverdueRow = (t: (typeof enrichedAll)[number]) =>
        Boolean(
          t.dueDate &&
            !t.completedAt &&
            t.columnType !== BoardColumnType.DONE &&
            new Date(t.dueDate).getTime() < todayStart.getTime(),
        );

      const orgAll = enrichedAll.filter(
        (t) => t.workspaceType !== WorkspaceType.PERSONAL,
      );
      const personalAll = enrichedAll.filter(
        (t) => t.workspaceType === WorkspaceType.PERSONAL,
      );
      taskStats = {
        total: enrichedAll.length,
        completed: enrichedAll.filter((t) => t.columnType === BoardColumnType.DONE)
          .length,
        overdue: enrichedAll.filter(isOverdueRow).length,
        dueSoon: enrichedAll.filter((t) => {
          if (t.columnType === BoardColumnType.DONE || !t.dueDate) return false;
          const due = new Date(t.dueDate).getTime();
          return due >= now && due <= now + threeDaysMs;
        }).length,
        assignedToMe: enrichedAll.filter((t) =>
          t.assignees.some((a) => a.id === userId),
        ).length,
        orgTotal: orgAll.length,
        orgCompleted: orgAll.filter((t) => t.columnType === BoardColumnType.DONE)
          .length,
        personalTotal: personalAll.length,
        personalCompleted: personalAll.filter(
          (t) => t.columnType === BoardColumnType.DONE,
        ).length,
      };

      const filteredAll = enrichedAll.filter((t) => {
        if (filter?.priority && t.priority !== filter.priority) return false;
        if (filter?.stageFilter && t.columnType !== filter.stageFilter) return false;
        if (filter?.assignedToMeOnly && !t.assignees.some((a) => a.id === userId))
          return false;
        if (filter?.overdueOnly && !isOverdueRow(t)) return false;
        if (q) {
          const matches =
            t.title.toLowerCase().includes(q) ||
            t.organizationName.toLowerCase().includes(q) ||
            t.projectName.toLowerCase().includes(q) ||
            t.boardName.toLowerCase().includes(q);
          if (!matches) return false;
        }
        return true;
      });
      const sliced = paginateArray(filteredAll, taskPage, taskLimit);
      pagedTasks = sliced.data;
      tasksPagination = sliced.pagination;
    }

    const orgPaged =
      filter?.orgPage !== undefined || filter?.orgLimit !== undefined
        ? paginateArray(
            filteredOrgs,
            parsePositiveInt(filter?.orgPage, 1, 10000),
            parsePositiveInt(filter?.orgLimit, 6, 100),
          )
        : null;
    const projectPaged =
      filter?.projectPage !== undefined || filter?.projectLimit !== undefined
        ? paginateArray(
            filteredProjects,
            parsePositiveInt(filter?.projectPage, 1, 10000),
            parsePositiveInt(filter?.projectLimit, 6, 100),
          )
        : null;
    const boardPaged =
      filter?.boardPage !== undefined || filter?.boardLimit !== undefined
        ? paginateArray(
            filteredBoards,
            parsePositiveInt(filter?.boardPage, 1, 10000),
            parsePositiveInt(filter?.boardLimit, 6, 100),
          )
        : null;

    return {
      organizations: orgPaged ? orgPaged.data : filteredOrgs,
      projects: projectPaged ? projectPaged.data : filteredProjects,
      boards: boardPaged ? boardPaged.data : filteredBoards,
      tasks: pagedTasks,
      ...(orgPaged ? { organizationsPagination: orgPaged.pagination } : {}),
      ...(projectPaged ? { projectsPagination: projectPaged.pagination } : {}),
      ...(boardPaged ? { boardsPagination: boardPaged.pagination } : {}),
      tasksPagination,
      taskStats,
    };
  }

  /** Aggregated Personal My Space hub: private personal tasks/projects + assigned org tasks + workload stats. */
  async getMySpace(
    userId: string,
    query?: {
      tab?: 'ALL' | 'PRIVATE' | 'ASSIGNED';
      page?: number;
      limit?: number;
      projectPage?: number;
      projectLimit?: number;
    },
  ) {
    const hasPagination =
      query?.page !== undefined ||
      query?.limit !== undefined ||
      query?.projectPage !== undefined ||
      query?.projectLimit !== undefined;
    const canSqlTaskQuery =
      hasPagination && typeof this.taskRepo.createQueryBuilder === 'function';

    const [overview, sharedWithMeCountSql] = await Promise.all([
      this.loadWorkspaceOverviewData(userId, undefined, {
        onlyPersonalOrAssigned: true,
        skipTasksLoad: canSqlTaskQuery,
      }),
      typeof this.projectMemberRepo?.createQueryBuilder === 'function'
        ? this.projectMemberRepo
            .createQueryBuilder('pm')
            .innerJoin('pm.project', 'project')
            .innerJoin('project.organization', 'org')
            .where('pm.userId = :userId', { userId })
            .andWhere('org.workspaceType = :personalType', {
              personalType: WorkspaceType.PERSONAL,
            })
            .andWhere('org.ownerId != :userId', { userId })
            .getCount()
        : Promise.resolve(null),
    ]);
    let personalWorkspace: Organization | null =
      overview.orgMemberships.find(
        (m) => m.organization?.workspaceType === WorkspaceType.PERSONAL,
      )?.organization ?? null;

    if (!personalWorkspace && this.orgRepo) {
      personalWorkspace = await this.orgRepo.findOne({
        where: { ownerId: userId, workspaceType: WorkspaceType.PERSONAL },
      });
      if (!personalWorkspace) {
        personalWorkspace = await this.orgRepo.save(
          this.orgRepo.create({
            name: 'My Space',
            description: 'Personal workspace',
            workspaceType: WorkspaceType.PERSONAL,
            ownerId: userId,
          }),
        );
        await this.organizationMemberRepo.save(
          this.organizationMemberRepo.create({
            userId,
            organizationId: personalWorkspace.id,
            role: OrganizationRole.OWNER,
          }),
        );
      }
    }

    const personalProjects = personalWorkspace
      ? overview.projects.filter((p) => p.organizationId === personalWorkspace.id)
      : [];
    const personalProjectIds = personalProjects.map((p) => p.id);
    const personalProjectIdSet = new Set(personalProjectIds);
    const orgWorkspaceIds = new Set(
      overview.orgMemberships
        .filter((m) => m.organization?.workspaceType === WorkspaceType.ORGANIZATION)
        .map((m) => m.organizationId),
    );
    const orgProjectIds = new Set(
      overview.projects
        .filter((p) => orgWorkspaceIds.has(p.organizationId))
        .map((p) => p.id),
    );
    const orgBoardIds = overview.boards
      .filter((b) => orgProjectIds.has(b.projectId))
      .map((b) => b.id);

    const sharedWithMeCount =
      sharedWithMeCountSql !== null
        ? sharedWithMeCountSql
        : overview.userProjectMemberships.filter(
            (pm) =>
              pm.project?.organization?.workspaceType === WorkspaceType.PERSONAL &&
              pm.project.organization.ownerId !== userId,
          ).length;

    if (canSqlTaskQuery) {
      const tab = query?.tab ?? 'ALL';
      const scopeClause =
        tab === 'PRIVATE'
          ? 'MY_SPACE_PRIVATE'
          : tab === 'ASSIGNED'
            ? 'MY_SPACE_ASSIGNED'
            : 'MY_SPACE_ALL';
      const wqPage = parsePositiveInt(query?.page, 1, 10000);
      const wqLimit = parsePositiveInt(query?.limit, 10, 200);
      const boardIds = overview.boards.map((b) => b.id);

      const [{ tasks: rawPageTasks, total }, taskStats] = await Promise.all([
        this.queryWorkspaceTasks({
          userId,
          orgMemberships: overview.orgMemberships,
          projects: overview.projects,
          boards: overview.boards,
          boardIds,
          page: wqPage,
          limit: wqLimit,
          scopeClause,
          personalProjectIds,
          orgBoardIds,
        }),
        this.queryMySpaceStats(
          boardIds,
          personalProjectIds,
          orgBoardIds,
          userId,
        ),
      ]);

      const workQueueTasks = await this.enrichTasksWithContext(
        rawPageTasks,
        overview.orgMemberships,
        overview.projects,
        overview.boards,
        overview.columns,
      );

      const projectsPaged = paginateArray(
        personalProjects,
        parsePositiveInt(query?.projectPage, 1, 10000),
        parsePositiveInt(query?.projectLimit, 6, 100),
      );

      return {
        personalWorkspace: personalWorkspace
          ? {
              id: personalWorkspace.id,
              name: personalWorkspace.name,
              description: personalWorkspace.description,
              workspaceType: personalWorkspace.workspaceType,
            }
          : null,
        personalProjects: projectsPaged.data,
        personalProjectsPagination: projectsPaged.pagination,
        personalTasks: [],
        assignedOrgTasks: [],
        workQueueTasks,
        workQueuePagination: {
          total,
          page: wqPage,
          limit: wqLimit,
          totalPages: Math.max(1, Math.ceil(total / wqLimit)),
        },
        sharedWithMeCount,
        stats: {
          personalProjectsCount: personalProjects.length,
          ...taskStats,
        },
      };
    }

    const enrichedTasks = await this.enrichTasksWithContext(
      overview.tasks,
      overview.orgMemberships,
      overview.projects,
      overview.boards,
      overview.columns,
    );

    const personalTasks = enrichedTasks.filter((t) =>
      personalProjectIdSet.has(t.projectId),
    );
    const assignedOrgTasks = enrichedTasks.filter(
      (t) =>
        !personalProjectIdSet.has(t.projectId) &&
        t.workspaceType === WorkspaceType.ORGANIZATION &&
        t.assignees.some((a) => a.id === userId),
    );

    const trackedTasks = [...personalTasks, ...assignedOrgTasks];
    const now = Date.now();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    const completedCount = trackedTasks.filter(
      (t) => t.columnType === BoardColumnType.DONE,
    ).length;
    const pendingCount = trackedTasks.length - completedCount;
    const overdueCount = trackedTasks.filter(
      (t) =>
        t.columnType !== BoardColumnType.DONE &&
        t.dueDate &&
        new Date(t.dueDate).getTime() < now,
    ).length;
    const dueSoonCount = trackedTasks.filter((t) => {
      if (t.columnType === BoardColumnType.DONE || !t.dueDate) return false;
      const due = new Date(t.dueDate).getTime();
      return due >= now && due <= now + threeDaysMs;
    }).length;

    if (hasPagination) {
      const tab = query?.tab ?? 'ALL';
      const wqSource =
        tab === 'PRIVATE'
          ? personalTasks
          : tab === 'ASSIGNED'
            ? assignedOrgTasks
            : trackedTasks;
      const wqPaged = paginateArray(
        wqSource,
        parsePositiveInt(query?.page, 1, 10000),
        parsePositiveInt(query?.limit, 10, 200),
      );
      const projectsPaged = paginateArray(
        personalProjects,
        parsePositiveInt(query?.projectPage, 1, 10000),
        parsePositiveInt(query?.projectLimit, 6, 100),
      );

      return {
        personalWorkspace: personalWorkspace
          ? {
              id: personalWorkspace.id,
              name: personalWorkspace.name,
              description: personalWorkspace.description,
              workspaceType: personalWorkspace.workspaceType,
            }
          : null,
        personalProjects: projectsPaged.data,
        personalProjectsPagination: projectsPaged.pagination,
        personalTasks,
        assignedOrgTasks,
        workQueueTasks: wqPaged.data,
        workQueuePagination: wqPaged.pagination,
        sharedWithMeCount,
        stats: {
          personalProjectsCount: personalProjects.length,
          totalPersonalTasks: personalTasks.length,
          totalAssignedOrgTasks: assignedOrgTasks.length,
          completedCount,
          pendingCount,
          overdueCount,
          dueSoonCount,
        },
      };
    }

    return {
      personalWorkspace: personalWorkspace
        ? {
            id: personalWorkspace.id,
            name: personalWorkspace.name,
            description: personalWorkspace.description,
            workspaceType: personalWorkspace.workspaceType,
          }
        : null,
      personalProjects,
      personalTasks,
      assignedOrgTasks,
      sharedWithMeCount,
      stats: {
        personalProjectsCount: personalProjects.length,
        totalPersonalTasks: personalTasks.length,
        totalAssignedOrgTasks: assignedOrgTasks.length,
        completedCount,
        pendingCount,
        overdueCount,
        dueSoonCount,
      },
    };
  }

  // --- Task CRUD ---

  async createTask(
    projectId: string,
    boardId: string,
    userId: string,
    dto: CreateTaskDto,
  ) {
    const project = await this.resolveProjectWriteAccess(projectId, userId, 'canCreate');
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

    const validatedAssigneeIds =
      dto.assigneeIds && dto.assigneeIds.length > 0
        ? await this.validateEligibleAssignees(
            projectId,
            project.organizationId,
            dto.assigneeIds,
          )
        : [];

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
      estimateMinutes:
        dto.estimateMinutes ??
        this.computeEstimateMinutesFromDates(startDate, dueDate),
      completedAt: column.type === BoardColumnType.DONE ? new Date() : null,
      createdById: userId,
    });

    const savedTask = await this.taskRepo.save(task);

    if (validatedAssigneeIds.length > 0) {
      const addedAssignees = await this.assignUsersToTask(
        savedTask.id,
        validatedAssigneeIds,
        userId,
        project.organizationId,
        projectId,
        true,
      );
      if (addedAssignees.length > 0) {
        await this.notificationsService?.emitToUsers({
          actorId: userId,
          recipientIds: addedAssignees,
          organizationId: project.organizationId,
          projectId,
          boardId,
          taskId: savedTask.id,
          type: NotificationCategory.TASK_ASSIGNED,
          title: `Task assigned: ${savedTask.title}`,
          message: `You were assigned to "${savedTask.title}" in ${project.name}.`,
          actionUrl: `/organizations/${project.organizationId}/projects/${projectId}/board?boardId=${boardId}`,
        });
      }
    }

    if (dto.labelIds && dto.labelIds.length > 0) {
      await this.assignLabelsToTask(projectId, savedTask.id, dto.labelIds);
    }

    await this.emitTaskMentions({
      project,
      boardId,
      taskId: savedTask.id,
      taskTitle: savedTask.title,
      actorId: userId,
      nextText: [dto.title, dto.description].filter(Boolean).join(' '),
      previousText: null,
    });

    return this.getTaskById(projectId, boardId, savedTask.id, userId);
  }

  async getTasksByBoard(
    projectId: string,
    boardId: string,
    userId: string,
    boardColumnId?: string,
    mineOnly = false,
  ) {
    await this.resolveProjectReadAccess(projectId, userId);

    const [, column] = await Promise.all([
      this.verifyBoardInProject(projectId, boardId),
      boardColumnId ? this.findBoardColumn(boardColumnId) : Promise.resolve(null),
    ]);

    const where: Record<string, unknown> = { boardId };
    if (boardColumnId) {
      if (!column || column.boardId !== boardId) {
        throw new NotFoundException('Column not found in this board');
      }
      where.boardColumnId = boardColumnId;
    }

    const tasks = await this.taskRepo.find({
      where,
      order: { position: 'ASC', createdAt: 'DESC' },
    });

    const formatted = await this.formatTasks(tasks);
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
    await this.resolveProjectReadAccess(projectId, userId);
    const [, task] = await Promise.all([
      this.verifyBoardInProject(projectId, boardId),
      this.findTask(taskId),
    ]);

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
    const project = await this.resolveProjectWriteAccess(projectId, userId, 'canEdit');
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

    const previousMentionText = [task.title, task.description]
      .filter(Boolean)
      .join(' ');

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

    if (dto.title !== undefined || dto.description !== undefined) {
      const nextMentionText = [savedTask.title, savedTask.description]
        .filter(Boolean)
        .join(' ');
      await this.emitTaskMentions({
        project,
        boardId,
        taskId: savedTask.id,
        taskTitle: savedTask.title,
        actorId: userId,
        nextText: nextMentionText,
        previousText: previousMentionText,
      });
    }

    return this.formatTask(savedTask);
  }

  private async emitTaskMentions(params: {
    project: Project;
    boardId: string;
    taskId: string;
    taskTitle: string;
    actorId: string;
    nextText: string;
    previousText: string | null;
  }) {
    const {
      project,
      boardId,
      taskId,
      taskTitle,
      actorId,
      nextText,
      previousText,
    } = params;

    if (!this.notificationsService || !nextText.includes('@')) {
      return;
    }

    const organization =
      project.organization ??
      (this.orgRepo
        ? await this.orgRepo.findOne({
            where: { id: project.organizationId },
          })
        : null);
    const isPersonal = organization?.workspaceType === WorkspaceType.PERSONAL;

    const candidateMap = new Map<
      string,
      { userId: string; name?: string | null; email?: string | null }
    >();

    const projectMembers = await this.projectMemberRepo.find({
      where: { projectId: project.id },
      relations: { user: true },
    });
    for (const pm of projectMembers) {
      candidateMap.set(pm.userId, {
        userId: pm.userId,
        name: pm.user?.name,
        email: pm.user?.email,
      });
    }

    if (!isPersonal) {
      const orgMembers = await this.organizationMemberRepo.find({
        where: { organizationId: project.organizationId },
        relations: { user: true },
      });
      for (const om of orgMembers) {
        if (!candidateMap.has(om.userId)) {
          candidateMap.set(om.userId, {
            userId: om.userId,
            name: om.user?.name,
            email: om.user?.email,
          });
        }
      }
    } else if (
      organization?.ownerId &&
      !candidateMap.has(organization.ownerId)
    ) {
      const owner = await this.userRepo.findOne({
        where: { id: organization.ownerId },
      });
      if (owner) {
        candidateMap.set(owner.id, {
          userId: owner.id,
          name: owner.name,
          email: owner.email,
        });
      }
    }

    candidateMap.delete(actorId);
    const candidates = Array.from(candidateMap.values());
    if (candidates.length === 0) return;

    const nextMentionedIds = extractMentionedUserIds(nextText, candidates);
    const prevMentionedSet = new Set(
      previousText ? extractMentionedUserIds(previousText, candidates) : [],
    );
    const newlyMentionedIds = nextMentionedIds.filter(
      (id) => !prevMentionedSet.has(id),
    );
    if (newlyMentionedIds.length === 0) return;

    await this.notificationsService.emitToUsers({
      actorId,
      recipientIds: newlyMentionedIds,
      organizationId: isPersonal ? null : project.organizationId,
      projectId: project.id,
      boardId,
      taskId,
      type: NotificationCategory.MENTIONED,
      title: `Mentioned in "${taskTitle}"`,
      message: `You were mentioned on task "${taskTitle}" in ${project.name}.`,
      actionUrl: buildTaskActionUrl(
        project.organizationId,
        project.id,
        boardId,
        taskId,
        isPersonal,
      ),
    });
  }

  async deleteTask(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
  ) {
    await this.resolveProjectWriteAccess(projectId, userId, 'canDelete');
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
    const project = await this.resolveProjectWriteAccess(projectId, userId, 'canEdit');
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

    const movedTask = await this.findTask(taskId);
    if (!isSameColumn && this.notificationsService) {
      const [assignees, projectAdmins, orgAdmins] = await Promise.all([
        this.taskAssigneeRepo.find({ where: { taskId } }),
        this.projectMemberRepo.find({
          where: {
            projectId,
            role: In([ProjectRole.MANAGER, ProjectRole.ADMIN]),
          },
        }),
        this.organizationMemberRepo.find({
          where: {
            organizationId: project.organizationId,
            role: In([OrganizationRole.OWNER, OrganizationRole.ADMIN]),
          },
        }),
      ]);
      await this.notificationsService.emitToUsers({
        actorId: userId,
        recipientIds: [
          task.createdById,
          ...assignees.map((a) => a.userId),
          ...projectAdmins.map((pm) => pm.userId),
          ...orgAdmins.map((om) => om.userId),
        ],
        organizationId: project.organizationId,
        projectId,
        boardId,
        taskId,
        type: NotificationCategory.TASK_STATUS_CHANGED,
        title: `Task moved to ${targetColumn.name}`,
        message: `"${task.title}" was moved to ${targetColumn.name} in ${project.name}.`,
        actionUrl: `/organizations/${project.organizationId}/projects/${projectId}/board?boardId=${boardId}`,
      });
    }

    return this.formatTask(movedTask);
  }

  // --- Assignees ---

  /** Verify all candidate assignees exist and belong to the target project. */
  private async validateEligibleAssignees(
    projectId: string,
    organizationId: string,
    userIds: string[],
  ): Promise<string[]> {
    const uniqueUserIds = [...new Set(userIds)];
    if (uniqueUserIds.length === 0) return [];

    const users = await this.userRepo.findBy({ id: In(uniqueUserIds) });
    if (users.length !== uniqueUserIds.length) {
      throw new NotFoundException('One or more users not found');
    }

    const [org, projectMembers] = await Promise.all([
      this.orgRepo
        ? this.orgRepo.findOne({ where: { id: organizationId } })
        : Promise.resolve(null),
      this.projectMemberRepo.findBy({
        projectId,
        userId: In(uniqueUserIds),
      }),
    ]);

    const memberIds = new Set(projectMembers.map((pm) => pm.userId));
    if (org?.workspaceType === WorkspaceType.PERSONAL) {
      memberIds.add(org.ownerId);
    }

    const allEligible = uniqueUserIds.every((uid) => memberIds.has(uid));
    if (!allEligible) {
      throw new BadRequestException(
        'One or more users are not members of this project',
      );
    }

    return uniqueUserIds;
  }

  private async assignUsersToTask(
    taskId: string,
    userIds: string[],
    assignedById: string,
    organizationId: string,
    projectId?: string,
    alreadyValidated = false,
  ): Promise<string[]> {
    let uniqueUserIds = [...new Set(userIds)];
    if (uniqueUserIds.length === 0) return [];

    if (!alreadyValidated) {
      const targetProjectId = projectId ?? (await this.findTask(taskId)).projectId;
      uniqueUserIds = await this.validateEligibleAssignees(
        targetProjectId,
        organizationId,
        uniqueUserIds,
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
    return toAssign;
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
    const project = await this.resolveProjectWriteAccess(projectId, userId, 'canEdit');
    await this.verifyBoardInProject(projectId, boardId);

    const task = await this.findTask(taskId);
    if (task.boardId !== boardId) {
      throw new NotFoundException('Task not found in this board');
    }

    const newlyAssigned = await this.assignUsersToTask(
      taskId,
      dto.assignees.map((a) => a.userId),
      userId,
      project.organizationId,
      projectId,
    );

    if (newlyAssigned.length > 0) {
      await this.notificationsService?.emitToUsers({
        actorId: userId,
        recipientIds: newlyAssigned,
        organizationId: project.organizationId,
        projectId,
        boardId,
        taskId,
        type: NotificationCategory.TASK_ASSIGNED,
        title: `Task assigned: ${task.title}`,
        message: `You were assigned to "${task.title}" in ${project.name}.`,
        actionUrl: `/organizations/${project.organizationId}/projects/${projectId}/board?boardId=${boardId}`,
      });
    }

    return this.formatTask(await this.findTask(taskId));
  }

  async unassignTask(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
    assigneeUserId: string,
  ) {
    await this.resolveProjectWriteAccess(projectId, userId, 'canEdit');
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
    await this.checkProjectWriteAccess(project, userId, 'canCreate');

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
    await this.checkProjectWriteAccess(project, userId, 'canEdit');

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
    await this.checkProjectWriteAccess(project, userId, 'canDelete');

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
    await this.resolveProjectWriteAccess(projectId, userId, 'canEdit');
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
    await this.resolveProjectWriteAccess(projectId, userId, 'canEdit');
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
    await this.resolveProjectWriteAccess(projectId, userId, 'canEdit');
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
    await this.resolveProjectWriteAccess(projectId, userId, 'canEdit');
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

  private async formatTasks(tasks: Task[]) {
    if (tasks.length === 0) {
      return [];
    }

    const taskIds = tasks.map((t) => t.id);
    const [assignees, labelAssignments, dependencies, subtasks] = await Promise.all([
      this.taskAssigneeRepo.find({ where: { taskId: In(taskIds) } }),
      this.taskLabelAssignmentRepo.find({ where: { taskId: In(taskIds) } }),
      this.taskDependencyRepo.find({ where: { taskId: In(taskIds) } }),
      this.taskRepo.find({
        where: { parentTaskId: In(taskIds) },
        order: { position: 'ASC', createdAt: 'ASC' },
      }),
    ]);

    const assigneeUserIds = Array.from(new Set(assignees.map((a) => a.userId)));
    const labelIds = Array.from(new Set(labelAssignments.map((l) => l.labelId)));

    const [assigneeUsers, labelEntities] = await Promise.all([
      assigneeUserIds.length > 0
        ? this.userRepo.findBy({ id: In(assigneeUserIds) })
        : Promise.resolve([]),
      labelIds.length > 0
        ? this.taskLabelRepo.findBy({ id: In(labelIds) })
        : Promise.resolve([]),
    ]);

    const userMap = new Map(assigneeUsers.map((u) => [u.id, u]));
    const labelMap = new Map(labelEntities.map((l) => [l.id, l]));

    const assigneesByTask = new Map<string, TaskAssignee[]>();
    for (const row of assignees) {
      const list = assigneesByTask.get(row.taskId) ?? [];
      list.push(row);
      assigneesByTask.set(row.taskId, list);
    }

    const labelsByTask = new Map<string, TaskLabelAssignment[]>();
    for (const row of labelAssignments) {
      const list = labelsByTask.get(row.taskId) ?? [];
      list.push(row);
      labelsByTask.set(row.taskId, list);
    }

    const depsByTask = new Map<string, TaskDependency[]>();
    for (const row of dependencies) {
      const list = depsByTask.get(row.taskId) ?? [];
      list.push(row);
      depsByTask.set(row.taskId, list);
    }

    const subtasksByParent = new Map<string, Task[]>();
    for (const sub of subtasks) {
      if (!sub.parentTaskId) continue;
      const list = subtasksByParent.get(sub.parentTaskId) ?? [];
      list.push(sub);
      subtasksByParent.set(sub.parentTaskId, list);
    }

    return tasks.map((task) => {
      const taskAssigneeUsers = (assigneesByTask.get(task.id) ?? [])
        .map((a) => userMap.get(a.userId))
        .filter((u): u is UserEntity => Boolean(u));

      const taskLabelEntities = (labelsByTask.get(task.id) ?? [])
        .map((la) => labelMap.get(la.labelId))
        .filter((l): l is TaskLabel => Boolean(l));

      const taskDependencies = depsByTask.get(task.id) ?? [];
      const taskSubtasks = subtasksByParent.get(task.id) ?? [];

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
        assignees: taskAssigneeUsers.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
        })),
        labels: taskLabelEntities.map((l) => ({
          id: l.id,
          name: l.name,
          color: l.color,
        })),
        dependencies: taskDependencies.map((d) => ({
          id: d.id,
          dependsOnTaskId: d.dependsOnTaskId,
          type: d.type,
        })),
        subtasks: taskSubtasks.map((s) => ({
          id: s.id,
          title: s.title,
          priority: s.priority,
          boardColumnId: s.boardColumnId,
          position: s.position,
        })),
      };
    });
  }

  private async formatTask(task: Task) {
    const [formatted] = await this.formatTasks([task]);
    return formatted;
  }
}
