import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { vi } from 'vitest';
import {
  BoardColumn,
  BoardColumnType,
} from '../boards/entities/board-column.entity.js';
import { Board } from '../boards/entities/board.entity.js';
import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';
import {
  ProjectMember,
  ProjectRole,
} from '../projects/entities/project-member.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { TaskAssignee } from './entities/task-assignee.entity.js';
import { TaskDependency } from './entities/task-dependency.entity.js';
import { TaskLabelAssignment } from './entities/task-label-assignment.entity.js';
import { TaskLabel } from './entities/task-label.entity.js';
import { Task, TaskPriority } from './entities/task.entity.js';
import { TasksService } from './tasks.service.js';

function createMockRepo() {
  return {
    findOne: vi.fn(),
    find: vi.fn().mockResolvedValue([]),
    findBy: vi.fn().mockResolvedValue([]),
    count: vi.fn(),
    create: vi.fn((data) => ({ ...data })),
    save: vi.fn(async (data) => ({ id: data.id ?? 'generated-id', ...data })),
    update: vi.fn(),
    delete: vi.fn(),
    remove: vi.fn(),
  };
}

describe('TasksService', () => {
  let service: TasksService;
  let taskRepo: ReturnType<typeof createMockRepo>;
  let taskAssigneeRepo: ReturnType<typeof createMockRepo>;
  let taskDependencyRepo: ReturnType<typeof createMockRepo>;
  let taskLabelRepo: ReturnType<typeof createMockRepo>;
  let taskLabelAssignmentRepo: ReturnType<typeof createMockRepo>;
  let boardColumnRepo: ReturnType<typeof createMockRepo>;
  let boardRepo: ReturnType<typeof createMockRepo>;
  let projectRepo: ReturnType<typeof createMockRepo>;
  let orgMemberRepo: ReturnType<typeof createMockRepo>;
  let projectMemberRepo: ReturnType<typeof createMockRepo>;
  let userRepo: ReturnType<typeof createMockRepo>;
  let txManager: {
    find: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };

  const project = {
    id: 'proj-1',
    organizationId: 'org-1',
    name: 'Project Alpha',
  };

  const board = {
    id: 'board-1',
    projectId: 'proj-1',
    name: 'Main Board',
  };

  beforeEach(async () => {
    taskRepo = createMockRepo();
    taskAssigneeRepo = createMockRepo();
    taskDependencyRepo = createMockRepo();
    taskLabelRepo = createMockRepo();
    taskLabelAssignmentRepo = createMockRepo();
    boardColumnRepo = createMockRepo();
    boardRepo = createMockRepo();
    projectRepo = createMockRepo();
    orgMemberRepo = createMockRepo();
    projectMemberRepo = createMockRepo();
    userRepo = createMockRepo();

    txManager = {
      find: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
    };

    const dataSource = {
      transaction: vi.fn(async (cb) => cb(txManager)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: getRepositoryToken(Task), useValue: taskRepo },
        { provide: getRepositoryToken(TaskAssignee), useValue: taskAssigneeRepo },
        {
          provide: getRepositoryToken(TaskDependency),
          useValue: taskDependencyRepo,
        },
        { provide: getRepositoryToken(TaskLabel), useValue: taskLabelRepo },
        {
          provide: getRepositoryToken(TaskLabelAssignment),
          useValue: taskLabelAssignmentRepo,
        },
        { provide: getRepositoryToken(BoardColumn), useValue: boardColumnRepo },
        { provide: getRepositoryToken(Board), useValue: boardRepo },
        { provide: getRepositoryToken(Project), useValue: projectRepo },
        {
          provide: getRepositoryToken(OrganizationMember),
          useValue: orgMemberRepo,
        },
        {
          provide: getRepositoryToken(ProjectMember),
          useValue: projectMemberRepo,
        },
        { provide: getRepositoryToken(UserEntity), useValue: userRepo },
        { provide: getDataSourceToken(), useValue: dataSource },
      ],
    }).compile();

    service = module.get(TasksService);
  });

  it('allows project Member to create a task and skips In([]) on empty relations', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'member-1',
      role: OrganizationRole.MEMBER,
    });
    projectMemberRepo.findOne.mockResolvedValue({
      projectId: 'proj-1',
      userId: 'member-1',
      role: ProjectRole.MEMBER,
    });
    boardRepo.findOne.mockResolvedValue(board);
    boardColumnRepo.findOne.mockResolvedValue({
      id: 'col-done',
      boardId: 'board-1',
      type: BoardColumnType.DONE,
    });
    taskRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'task-1',
        projectId: 'proj-1',
        boardId: 'board-1',
        boardColumnId: 'col-done',
        parentTaskId: null,
        title: 'Ship release',
        description: null,
        priority: TaskPriority.HIGH,
        startDate: null,
        dueDate: null,
        position: 0,
        estimateMinutes: null,
        completedAt: new Date(),
        createdById: 'member-1',
      });
    taskRepo.save.mockImplementation(async (t) => ({ id: 'task-1', ...t }));

    const created = await service.createTask('proj-1', 'board-1', 'member-1', {
      title: 'Ship release',
      boardColumnId: 'col-done',
      priority: TaskPriority.HIGH,
    });

    expect(created.title).toBe('Ship release');
    expect(created.completedAt).toBeTruthy();
    expect(userRepo.findBy).not.toHaveBeenCalled();
    expect(taskLabelRepo.findBy).not.toHaveBeenCalled();
  });

  it('forbids project Viewer from creating tasks', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'viewer-1',
      role: OrganizationRole.MEMBER,
    });
    projectMemberRepo.findOne.mockResolvedValue({
      projectId: 'proj-1',
      userId: 'viewer-1',
      role: ProjectRole.VIEWER,
    });

    await expect(
      service.createTask('proj-1', 'board-1', 'viewer-1', {
        title: 'Should fail',
        boardColumnId: 'col-1',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('compacts positions and updates completedAt when moving task to DONE column', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      role: OrganizationRole.OWNER,
    });
    boardRepo.findOne.mockResolvedValue(board);
    const task = {
      id: 'task-1',
      projectId: 'proj-1',
      boardId: 'board-1',
      boardColumnId: 'col-todo',
      position: 0,
      completedAt: null,
      title: 'Implement API',
      priority: TaskPriority.MEDIUM,
    };
    taskRepo.findOne.mockResolvedValue(task);
    boardColumnRepo.findOne.mockResolvedValue({
      id: 'col-done',
      boardId: 'board-1',
      type: BoardColumnType.DONE,
    });

    txManager.find
      .mockResolvedValueOnce([{ id: 'task-existing', position: 0 }])
      .mockResolvedValueOnce([{ id: 'task-other', position: 1 }]);

    await service.moveTask('proj-1', 'board-1', 'task-1', 'user-1', {
      boardColumnId: 'col-done',
      position: 0,
    });

    expect(txManager.update).toHaveBeenCalledWith(
      Task,
      { id: 'task-1' },
      expect.objectContaining({
        boardColumnId: 'col-done',
        position: 0,
        completedAt: expect.any(Date),
      }),
    );
    expect(txManager.update).toHaveBeenCalledWith(
      Task,
      { id: 'task-existing' },
      { position: 1 },
    );
    expect(txManager.update).toHaveBeenCalledWith(
      Task,
      { id: 'task-other' },
      { position: 0 },
    );
  });

  it('throws ConflictException when creating a duplicate project label', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      role: OrganizationRole.OWNER,
    });
    taskLabelRepo.findOne.mockResolvedValue({
      id: 'lbl-1',
      projectId: 'proj-1',
      name: 'Bug',
    });

    await expect(
      service.createTaskLabel('proj-1', 'user-1', { name: 'Bug', color: '#EF4444' }),
    ).rejects.toThrow(ConflictException);
  });

  it('detects transitive circular dependencies across tasks (A -> B -> C -> A)', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      role: OrganizationRole.OWNER,
    });
    boardRepo.findOne.mockResolvedValue(board);
    taskRepo.findOne
      .mockResolvedValueOnce({ id: 'task-A', boardId: 'board-1' })
      .mockResolvedValueOnce({ id: 'task-C', boardId: 'board-1' });
    taskDependencyRepo.findOne.mockResolvedValue(null);
    taskRepo.find.mockResolvedValue([
      { id: 'task-A' },
      { id: 'task-B' },
      { id: 'task-C' },
    ]);
    // C depends on B, B depends on A => adding A depends on C forms a 3-node cycle
    taskDependencyRepo.find.mockResolvedValue([
      { taskId: 'task-C', dependsOnTaskId: 'task-B' },
      { taskId: 'task-B', dependsOnTaskId: 'task-A' },
    ]);

    await expect(
      service.addTaskDependency('proj-1', 'board-1', 'task-A', 'user-1', {
        dependsOnTaskId: 'task-C',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('filters to only the current user tasks when mineOnly is true', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      role: OrganizationRole.MEMBER,
    });
    projectMemberRepo.findOne.mockResolvedValue({
      projectId: 'proj-1',
      userId: 'user-1',
      role: ProjectRole.MEMBER,
    });
    boardRepo.findOne.mockResolvedValue(board);
    taskRepo.find.mockResolvedValue([
      {
        id: 't-own-unassigned',
        projectId: 'proj-1',
        boardId: 'board-1',
        boardColumnId: 'col-1',
        title: 'My unassigned task',
        createdById: 'user-1',
        priority: TaskPriority.MEDIUM,
      },
      {
        id: 't-assigned-to-me',
        projectId: 'proj-1',
        boardId: 'board-1',
        boardColumnId: 'col-1',
        title: 'Assigned to me',
        createdById: 'user-2',
        priority: TaskPriority.HIGH,
      },
      {
        id: 't-other',
        projectId: 'proj-1',
        boardId: 'board-1',
        boardColumnId: 'col-1',
        title: 'Other task',
        createdById: 'user-2',
        priority: TaskPriority.LOW,
      },
    ]);

    taskAssigneeRepo.find.mockResolvedValue([
      { taskId: 't-assigned-to-me', userId: 'user-1' },
      { taskId: 't-other', userId: 'user-2' },
    ]);
    userRepo.findBy.mockResolvedValue([
      { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
      { id: 'user-2', name: 'Bob', email: 'bob@example.com' },
    ]);

    const mine = await service.getTasksByBoard(
      'proj-1',
      'board-1',
      'user-1',
      undefined,
      true,
    );

    expect(mine.map((t) => t.id)).toEqual([
      't-own-unassigned',
      't-assigned-to-me',
    ]);
  });

  it('returns organizations, projects, boards, and tasks in getDashboardOverview', async () => {
    orgMemberRepo.find.mockResolvedValue([
      {
        userId: 'user-1',
        organizationId: 'org-1',
        role: OrganizationRole.OWNER,
        joinedAt: new Date('2026-01-01T00:00:00Z'),
        organization: {
          id: 'org-1',
          name: 'Acme Org',
          description: 'Core workspace',
        },
      },
      {
        userId: 'user-1',
        organizationId: 'org-2',
        role: OrganizationRole.MEMBER,
        joinedAt: new Date('2026-02-01T00:00:00Z'),
        organization: {
          id: 'org-2',
          name: 'Empty Org',
          description: null,
        },
      },
    ]);
    projectRepo.find.mockResolvedValue([
      {
        id: 'proj-1',
        organizationId: 'org-1',
        name: 'Project Alpha',
        description: 'Main project',
        status: 'Active',
        priority: 'High',
        startDate: null,
        dueDate: null,
        archivedAt: null,
      },
    ]);
    boardRepo.find.mockResolvedValue([
      {
        id: 'board-1',
        projectId: 'proj-1',
        name: 'Sprint Board',
        description: 'Active sprint',
        isDefault: true,
        position: 0,
      },
      {
        id: 'board-2',
        projectId: 'proj-1',
        name: 'Icebox',
        description: null,
        isDefault: false,
        position: 1,
      },
    ]);
    boardColumnRepo.find.mockResolvedValue([
      { id: 'col-1', boardId: 'board-1', name: 'Done', type: BoardColumnType.DONE },
      { id: 'col-2', boardId: 'board-2', name: 'To Do', type: BoardColumnType.TODO },
    ]);
    taskRepo.find
      .mockResolvedValueOnce([
        {
          id: 't-1',
          projectId: 'proj-1',
          boardId: 'board-1',
          boardColumnId: 'col-1',
          title: 'Ship dashboard',
          priority: TaskPriority.HIGH,
          createdById: 'user-1',
        },
      ])
      .mockResolvedValue([]);

    const overview = await service.getDashboardOverview('user-1');

    expect(overview.organizations).toHaveLength(2);
    expect(overview.organizations[0]).toMatchObject({
      id: 'org-1',
      name: 'Acme Org',
      projectCount: 1,
      boardCount: 2,
      taskCount: 1,
    });
    expect(overview.organizations[1]).toMatchObject({
      id: 'org-2',
      projectCount: 0,
      boardCount: 0,
      taskCount: 0,
    });
    expect(overview.projects).toHaveLength(1);
    expect(overview.projects[0]).toMatchObject({
      id: 'proj-1',
      organizationName: 'Acme Org',
      boardCount: 2,
      taskCount: 1,
    });
    expect(overview.boards).toHaveLength(2);
    expect(overview.boards[0]).toMatchObject({
      id: 'board-1',
      columnCount: 1,
      taskCount: 1,
      doneCount: 1,
    });
    expect(overview.boards[1]).toMatchObject({
      id: 'board-2',
      columnCount: 1,
      taskCount: 0,
      doneCount: 0,
    });
    expect(overview.tasks).toHaveLength(1);
    expect(overview.tasks[0]).toMatchObject({
      id: 't-1',
      organizationName: 'Acme Org',
      projectName: 'Project Alpha',
      boardName: 'Sprint Board',
      columnType: BoardColumnType.DONE,
    });
  });

  it('batches relation queries across multiple tasks in getTasksByBoard (no N+1)', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      role: OrganizationRole.OWNER,
    });
    boardRepo.findOne.mockResolvedValue(board);
    taskRepo.find
      .mockResolvedValueOnce([
        { id: 't-1', projectId: 'proj-1', boardId: 'board-1', boardColumnId: 'col-1', title: 'One', priority: TaskPriority.HIGH },
        { id: 't-2', projectId: 'proj-1', boardId: 'board-1', boardColumnId: 'col-1', title: 'Two', priority: TaskPriority.LOW },
        { id: 't-3', projectId: 'proj-1', boardId: 'board-1', boardColumnId: 'col-1', title: 'Three', priority: TaskPriority.MEDIUM },
      ])
      .mockResolvedValueOnce([]); // batched subtasks query

    taskAssigneeRepo.find.mockResolvedValue([
      { taskId: 't-1', userId: 'u-1' },
      { taskId: 't-3', userId: 'u-1' },
    ]);
    userRepo.findBy.mockResolvedValue([
      { id: 'u-1', name: 'Alice', email: 'alice@example.com' },
    ]);

    const list = await service.getTasksByBoard('proj-1', 'board-1', 'user-1');

    expect(list).toHaveLength(3);
    expect(list[0].assignees).toEqual([{ id: 'u-1', name: 'Alice', email: 'alice@example.com' }]);
    expect(list[1].assignees).toEqual([]);
    expect(list[2].assignees).toEqual([{ id: 'u-1', name: 'Alice', email: 'alice@example.com' }]);
    expect(taskAssigneeRepo.find).toHaveBeenCalledTimes(1);
    expect(taskLabelAssignmentRepo.find).toHaveBeenCalledTimes(1);
    expect(taskDependencyRepo.find).toHaveBeenCalledTimes(1);
    expect(userRepo.findBy).toHaveBeenCalledTimes(1);
  });

  it('rejects assigning an organization member who is not a project member on assignTask and createTask', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'manager-1',
      role: OrganizationRole.OWNER,
    });
    boardRepo.findOne.mockResolvedValue(board);
    boardColumnRepo.findOne.mockResolvedValue({
      id: 'col-1',
      boardId: 'board-1',
      type: BoardColumnType.TODO,
    });
    userRepo.findBy.mockResolvedValue([
      { id: 'org-only-user', name: 'Org Only', email: 'orgonly@example.com' },
    ]);
    projectMemberRepo.findBy.mockResolvedValue([]);

    await expect(
      service.createTask('proj-1', 'board-1', 'manager-1', {
        title: 'Blocked task',
        boardColumnId: 'col-1',
        assigneeIds: ['org-only-user'],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(taskRepo.save).not.toHaveBeenCalled();

    taskRepo.findOne.mockResolvedValue({
      id: 'task-1',
      projectId: 'proj-1',
      boardId: 'board-1',
      boardColumnId: 'col-1',
      title: 'Existing task',
    });

    await expect(
      service.assignTask('proj-1', 'board-1', 'task-1', 'manager-1', {
        assignees: [{ userId: 'org-only-user' }],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(taskAssigneeRepo.save).not.toHaveBeenCalled();
  });

  it('allows assigning a user who is a project member', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'manager-1',
      role: OrganizationRole.OWNER,
    });
    boardRepo.findOne.mockResolvedValue(board);
    taskRepo.findOne.mockResolvedValue({
      id: 'task-1',
      projectId: 'proj-1',
      boardId: 'board-1',
      boardColumnId: 'col-1',
      title: 'Existing task',
      priority: TaskPriority.MEDIUM,
    });
    userRepo.findBy.mockResolvedValue([
      { id: 'proj-member-1', name: 'Bob', email: 'bob@example.com' },
    ]);
    projectMemberRepo.findBy.mockResolvedValue([
      { projectId: 'proj-1', userId: 'proj-member-1', role: ProjectRole.MEMBER },
    ]);
    taskAssigneeRepo.find
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ taskId: 'task-1', userId: 'proj-member-1' }]);

    const result = await service.assignTask('proj-1', 'board-1', 'task-1', 'manager-1', {
      assignees: [{ userId: 'proj-member-1' }],
    });

    expect(taskAssigneeRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: 'task-1', userId: 'proj-member-1' }),
    );
    expect(result.assignees).toEqual([
      { id: 'proj-member-1', name: 'Bob', email: 'bob@example.com' },
    ]);
  });
});
