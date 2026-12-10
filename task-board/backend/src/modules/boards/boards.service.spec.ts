import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { vi } from 'vitest';
import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';
import {
  ProjectMember,
  ProjectRole,
} from '../projects/entities/project-member.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import { BoardsService } from './boards.service.js';
import {
  BoardColumn,
  BoardColumnType,
} from './entities/board-column.entity.js';
import { Board } from './entities/board.entity.js';

function createMockRepo() {
  return {
    findOne: vi.fn(),
    find: vi.fn().mockResolvedValue([]),
    count: vi.fn(),
    create: vi.fn((data) => ({ ...data })),
    save: vi.fn(async (data) => ({ id: data.id ?? 'generated-id', ...data })),
    update: vi.fn(),
    remove: vi.fn(),
  };
}

describe('BoardsService', () => {
  let service: BoardsService;
  let boardRepo: ReturnType<typeof createMockRepo>;
  let boardColumnRepo: ReturnType<typeof createMockRepo>;
  let projectRepo: ReturnType<typeof createMockRepo>;
  let orgMemberRepo: ReturnType<typeof createMockRepo>;
  let projectMemberRepo: ReturnType<typeof createMockRepo>;
  let dataSource: {
    getRepository: ReturnType<typeof vi.fn>;
    transaction: ReturnType<typeof vi.fn>;
  };

  const project = {
    id: 'proj-1',
    organizationId: 'org-1',
    name: 'Project Alpha',
  };

  beforeEach(async () => {
    boardRepo = createMockRepo();
    boardColumnRepo = createMockRepo();
    projectRepo = createMockRepo();
    orgMemberRepo = createMockRepo();
    projectMemberRepo = createMockRepo();
    dataSource = {
      getRepository: vi.fn(() => ({ count: vi.fn().mockResolvedValue(0) })),
      transaction: vi.fn(async (cb) =>
        cb({
          update: vi.fn(),
          getRepository: (entity: unknown) => {
            if (entity === Board) return boardRepo;
            if (entity === BoardColumn) return boardColumnRepo;
            if (entity === Project) return projectRepo;
            throw new Error('Unexpected repository requested in transaction');
          },
        }),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BoardsService,
        { provide: getRepositoryToken(Board), useValue: boardRepo },
        { provide: getRepositoryToken(BoardColumn), useValue: boardColumnRepo },
        { provide: getRepositoryToken(Project), useValue: projectRepo },
        {
          provide: getRepositoryToken(OrganizationMember),
          useValue: orgMemberRepo,
        },
        {
          provide: getRepositoryToken(ProjectMember),
          useValue: projectMemberRepo,
        },
        { provide: getDataSourceToken(), useValue: dataSource },
      ],
    }).compile();

    service = module.get(BoardsService);
  });

  it('creates a default board with 4 static columns for the first board', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      role: OrganizationRole.OWNER,
    });
    boardRepo.count.mockResolvedValue(0);
    boardRepo.findOne.mockResolvedValue(null);

    let colSeq = 0;
    boardColumnRepo.save.mockImplementation(async (col) => ({
      id: `col-${++colSeq}`,
      ...col,
    }));

    const result = await service.createBoard('proj-1', 'user-1', {
      name: 'Main Board',
      description: 'Core workflow',
    });

    expect(result.name).toBe('Main Board');
    expect(result.isDefault).toBe(true);
    expect(result.position).toBe(0);
    expect(result.columns).toHaveLength(4);
    expect(result.columns.map((c) => c.type)).toEqual([
      BoardColumnType.TODO,
      BoardColumnType.IN_PROGRESS,
      BoardColumnType.REVIEW,
      BoardColumnType.DONE,
    ]);
  });

  it('backfills missing Review column and normalizes positions on existing boards', async () => {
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
    boardRepo.find.mockResolvedValue([
      {
        id: 'board-1',
        projectId: 'proj-1',
        name: 'Legacy Board',
        description: null,
        isDefault: true,
      },
    ]);
    boardColumnRepo.find.mockResolvedValue([
      {
        id: 'col-todo',
        boardId: 'board-1',
        name: 'To Do',
        type: BoardColumnType.TODO,
        color: '#808080',
        position: 0,
      },
      {
        id: 'col-prog',
        boardId: 'board-1',
        name: 'In Progress',
        type: BoardColumnType.IN_PROGRESS,
        color: '#3B82F6',
        position: 1,
      },
      {
        id: 'col-done',
        boardId: 'board-1',
        name: 'Done',
        type: BoardColumnType.DONE,
        color: '#10B981',
        position: 2,
      },
    ]);
    boardColumnRepo.save.mockImplementation(async (col) => ({
      id: 'col-review',
      ...col,
    }));

    const boards = await service.getBoardsByProject('proj-1', 'user-1');

    expect(boards).toHaveLength(1);
    expect(boards[0].columns.map((c) => c.type)).toEqual([
      BoardColumnType.TODO,
      BoardColumnType.IN_PROGRESS,
      BoardColumnType.REVIEW,
      BoardColumnType.DONE,
    ]);
    expect(boards[0].columns.map((c) => c.position)).toEqual([0, 1, 2, 3]);
    expect(boardColumnRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        boardId: 'board-1',
        name: 'Review',
        type: BoardColumnType.REVIEW,
        position: 2,
      }),
    );
    expect(boardColumnRepo.update).toHaveBeenCalledWith(
      { id: 'col-done' },
      { position: 3 },
    );
  });

  it('auto-creates a default 4-column board when an existing project has no boards', async () => {
    projectRepo.findOne.mockResolvedValue({
      ...project,
      createdById: 'owner-1',
    });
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
    boardRepo.find.mockResolvedValue([]);
    boardRepo.findOne.mockResolvedValue(null);
    boardRepo.save.mockResolvedValue({
      id: 'auto-board-1',
      projectId: 'proj-1',
      name: 'Project Alpha Board',
      description: null,
      position: 0,
      isDefault: true,
      createdById: 'owner-1',
    });
    boardColumnRepo.find.mockResolvedValue([]);
    let colIdx = 0;
    boardColumnRepo.save.mockImplementation(async (col) => ({
      id: `auto-col-${++colIdx}`,
      ...col,
    }));

    const boards = await service.getBoardsByProject('proj-1', 'user-1');

    expect(boards).toHaveLength(1);
    expect(boards[0].name).toBe('Project Alpha Board');
    expect(boards[0].isDefault).toBe(true);
    expect(boards[0].columns.map((c) => c.type)).toEqual([
      BoardColumnType.TODO,
      BoardColumnType.IN_PROGRESS,
      BoardColumnType.REVIEW,
      BoardColumnType.DONE,
    ]);
  });

  it('forbids board creation by plain project member', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-2',
      role: OrganizationRole.MEMBER,
    });
    projectMemberRepo.findOne.mockResolvedValue({
      projectId: 'proj-1',
      userId: 'user-2',
      role: ProjectRole.MEMBER,
    });

    await expect(
      service.createBoard('proj-1', 'user-2', { name: 'Blocked Board' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('returns static columns when updating a board', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      role: OrganizationRole.ADMIN,
    });
    boardRepo.findOne.mockResolvedValue({
      id: 'board-1',
      projectId: 'proj-1',
      name: 'Old Name',
      description: null,
      isDefault: true,
      position: 0,
      createdById: 'user-1',
    });
    boardColumnRepo.find.mockResolvedValue([
      {
        id: 'col-1',
        boardId: 'board-1',
        name: 'To Do',
        type: BoardColumnType.TODO,
        color: '#808080',
        position: 0,
        workLimit: null,
      },
      {
        id: 'col-2',
        boardId: 'board-1',
        name: 'In Progress',
        type: BoardColumnType.IN_PROGRESS,
        color: '#3B82F6',
        position: 1,
        workLimit: null,
      },
      {
        id: 'col-3',
        boardId: 'board-1',
        name: 'Review',
        type: BoardColumnType.REVIEW,
        color: '#F59E0B',
        position: 2,
        workLimit: null,
      },
      {
        id: 'col-4',
        boardId: 'board-1',
        name: 'Done',
        type: BoardColumnType.DONE,
        color: '#10B981',
        position: 3,
        workLimit: null,
      },
    ]);

    const updated = await service.updateBoard('proj-1', 'board-1', 'user-1', {
      name: 'Renamed Board',
    });

    expect(updated.name).toBe('Renamed Board');
    expect(updated.columns).toHaveLength(4);
    expect(updated.columns.map((c) => c.name)).toEqual([
      'To Do',
      'In Progress',
      'Review',
      'Done',
    ]);
  });

  it('prevents deleting the only board in a project', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      role: OrganizationRole.OWNER,
    });
    boardRepo.findOne.mockResolvedValue({
      id: 'board-1',
      projectId: 'proj-1',
      name: 'Only Board',
      isDefault: true,
    });
    boardRepo.count.mockResolvedValue(1);

    await expect(
      service.deleteBoard('proj-1', 'board-1', 'user-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects column mutations because columns are static', async () => {
    projectRepo.findOne.mockResolvedValue(project);
    orgMemberRepo.findOne.mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      role: OrganizationRole.OWNER,
    });
    boardRepo.findOne.mockResolvedValue({
      id: 'board-1',
      projectId: 'proj-1',
      name: 'Board',
    });
    boardColumnRepo.findOne.mockResolvedValue({
      id: 'col-1',
      boardId: 'board-1',
      name: 'To Do',
    });

    await expect(
      service.createBoardColumn('proj-1', 'board-1', 'user-1', {
        name: 'Extra',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.updateBoardColumn('proj-1', 'board-1', 'col-1', 'user-1', {
        name: 'Renamed',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.deleteBoardColumn('proj-1', 'board-1', 'col-1', 'user-1'),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.reorderColumns('proj-1', 'board-1', 'user-1', {
        columnIds: ['col-1'],
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
