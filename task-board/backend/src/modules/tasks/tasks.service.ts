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
import { ProjectAccessService } from '../projects/project-access.service.js';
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
import { NotificationsService } from '../notifications/notifications.service.js';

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
  ): Promise<Project> {
    if (this.projectAccessService) {
      const ctx = await this.projectAccessService.assertCanWriteTasks(
        projectId,
        userId,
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
  ): Promise<void> {
    if (this.projectAccessService) {
      await this.projectAccessService.assertCanWriteTasks(project.id, userId);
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

  // --- Cross-project tasks & workspace dashboard for current user ---

  private async loadWorkspaceOverviewData(
    userId: string,
    filter?: { organizationId?: string; workspaceType?: WorkspaceType },
  ) {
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

    if (orgMemberships.length === 0) {
      return {
        orgMemberships: [],
        userProjectMemberships: [],
        projects: [],
        boards: [],
        columns: [],
        tasks: [],
      };
    }

    const orgIds = orgMemberships.map((m) => m.organizationId);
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

    // Respect org-level project assignment policy: Org MEMBER only sees assigned projects
    const adminOrgIds = new Set(
      orgMemberships
        .filter((m) =>
          [OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(m.role),
        )
        .map((m) => m.organizationId),
    );
    const assignedProjectIds = new Set(
      userProjectMemberships.map((pm) => pm.projectId),
    );

    const projects =
      userProjectMemberships.length > 0 || allProjects.some((p) => !adminOrgIds.has(p.organizationId))
        ? allProjects.filter(
            (p) => adminOrgIds.has(p.organizationId) || assignedProjectIds.has(p.id),
          )
        : allProjects;

    if (projects.length === 0) {
      return {
        orgMemberships,
        userProjectMemberships,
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
        userProjectMemberships,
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

    return {
      orgMemberships,
      userProjectMemberships,
      projects,
      boards,
      columns,
      tasks,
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

  async getMyTasks(
    userId: string,
    filter?: { organizationId?: string; workspaceType?: WorkspaceType },
  ) {
    const { orgMemberships, projects, boards, columns, tasks } =
      await this.loadWorkspaceOverviewData(userId, filter);
    return this.enrichTasksWithContext(
      tasks,
      orgMemberships,
      projects,
      boards,
      columns,
    );
  }

  async getDashboardOverview(
    userId: string,
    filter?: { organizationId?: string; workspaceType?: WorkspaceType },
  ) {
    const { orgMemberships, projects, boards, columns, tasks } =
      await this.loadWorkspaceOverviewData(userId, filter);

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
          workspaceType: m.organization.workspaceType,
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
      }),
      tasks: enrichedTasks,
    };
  }

  /** Aggregated Personal My Space hub: private personal tasks/projects + assigned org tasks + workload stats. */
  async getMySpace(userId: string) {
    const overview = await this.loadWorkspaceOverviewData(userId);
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

    const enrichedTasks = await this.enrichTasksWithContext(
      overview.tasks,
      overview.orgMemberships,
      overview.projects,
      overview.boards,
      overview.columns,
    );

    const personalProjects = personalWorkspace
      ? overview.projects.filter((p) => p.organizationId === personalWorkspace.id)
      : [];
    const personalProjectIds = new Set(personalProjects.map((p) => p.id));

    const personalTasks = enrichedTasks.filter((t) =>
      personalProjectIds.has(t.projectId),
    );
    const assignedOrgTasks = enrichedTasks.filter(
      (t) =>
        !personalProjectIds.has(t.projectId) &&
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

    const projectMemberships = overview.userProjectMemberships;
    const sharedWithMeCount = projectMemberships.filter(
      (pm) =>
        pm.project?.organization?.workspaceType === WorkspaceType.PERSONAL &&
        pm.project.organization.ownerId !== userId,
    ).length;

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
    const project = await this.resolveProjectWriteAccess(projectId, userId);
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
      estimateMinutes: dto.estimateMinutes ?? null,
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
    const project = await this.resolveProjectWriteAccess(projectId, userId);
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

    const mentionText = [dto.title, dto.description].filter(Boolean).join(' ');
    if (mentionText.includes('@') && this.notificationsService) {
      const orgMembers = await this.organizationMemberRepo.find({
        where: { organizationId: project.organizationId },
        relations: { user: true },
      });
      const lower = mentionText.toLowerCase();
      const mentionedIds = orgMembers
        .filter((m) => {
          const emailHandle = m.user?.email?.split('@')[0]?.toLowerCase();
          const nameToken = m.user?.name?.trim().toLowerCase();
          return Boolean(
            (emailHandle && lower.includes(`@${emailHandle}`)) ||
              (nameToken && lower.includes(`@${nameToken}`)),
          );
        })
        .map((m) => m.userId);
      if (mentionedIds.length > 0) {
        await this.notificationsService.emitToUsers({
          actorId: userId,
          recipientIds: mentionedIds,
          organizationId: project.organizationId,
          projectId,
          boardId,
          taskId: savedTask.id,
          type: NotificationCategory.MENTIONED,
          title: `Mentioned in "${savedTask.title}"`,
          message: `You were mentioned on task "${savedTask.title}" in ${project.name}.`,
          actionUrl: `/organizations/${project.organizationId}/projects/${projectId}/board?boardId=${boardId}`,
        });
      }
    }

    return this.formatTask(savedTask);
  }

  async deleteTask(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
  ) {
    await this.resolveProjectWriteAccess(projectId, userId);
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
    const project = await this.resolveProjectWriteAccess(projectId, userId);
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
    const project = await this.resolveProjectWriteAccess(projectId, userId);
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
    await this.resolveProjectWriteAccess(projectId, userId);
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
    await this.resolveProjectWriteAccess(projectId, userId);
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
    await this.resolveProjectWriteAccess(projectId, userId);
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
    await this.resolveProjectWriteAccess(projectId, userId);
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
    await this.resolveProjectWriteAccess(projectId, userId);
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
