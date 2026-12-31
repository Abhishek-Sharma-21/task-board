import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Project } from './entities/project.entity.js';

import {
  Organization,
  WorkspaceType,
} from '../organizations/entities/organization.entity.js';
import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';
import { ProjectAccessService } from './project-access.service.js';

import {
  ProjectMember,
  ProjectRole,
} from './entities/project-member.entity.js';

import { Board } from '../boards/entities/board.entity.js';
import { BoardColumn } from '../boards/entities/board-column.entity.js';
import { DEFAULT_BOARD_COLUMNS } from '../boards/board-columns.constants.js';

import { CreateProjectDto } from './dto/create-project.dto.js';
import { ProjectQueryDto } from './dto/project-query.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,

    @InjectRepository(OrganizationMember)
    private readonly organizationMemberRepo: Repository<OrganizationMember>,

    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo: Repository<ProjectMember>,

    @InjectRepository(Board)
    private readonly boardRepo: Repository<Board>,

    @InjectRepository(BoardColumn)
    private readonly boardColumnRepo: Repository<BoardColumn>,

    @Optional()
    private readonly projectAccessService?: ProjectAccessService,

    @Optional()
    @InjectRepository(Organization)
    private readonly orgRepo?: Repository<Organization>,
  ) {}

  // CREATE PROJECT
  public async createProject(
    organizationId: string,
    userId: string,
    dto: CreateProjectDto,
  ) {
    // 1. Check organization membership
    const membership = await this.organizationMemberRepo.findOne({
      where: {
        organizationId,
        userId,
      },
    });

    if (!membership) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    // 2. Only Owner and Admin can create projects
    if (
      membership.role !== OrganizationRole.OWNER &&
      membership.role !== OrganizationRole.ADMIN
    ) {
      throw new ForbiddenException(
        `Only organization Owner and Admin can create projects. Your organization role is ${membership.role}.`,
      );
    }

    // 3. Validate project dates
    if (
      dto.startDate &&
      dto.dueDate &&
      new Date(dto.dueDate) < new Date(dto.startDate)
    ) {
      throw new BadRequestException(
        'Due date cannot be earlier than start date',
      );
    }

    // 4. Create project
    const project = this.projectRepo.create({
      organizationId,
      createdById: userId,
      name: dto.name,
      description: dto.description,
      coverImageUrl: dto.coverImageUrl,
      status: dto.status,
      priority: dto.priority,
      startDate: dto.startDate ? new Date(dto.startDate) : null,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
    });

    // 5. Save project
    const savedProject = await this.projectRepo.save(project);

    // 6. Automatically assign creator as MANAGER
    const projectMember = this.projectMemberRepo.create({
      projectId: savedProject.id,
      userId,
      role: ProjectRole.MANAGER,
    });

    await this.projectMemberRepo.save(projectMember);

    // 7. Create default board with static workflow columns (To Do, In Progress, Review, Done)
    const defaultBoard = this.boardRepo.create({
      projectId: savedProject.id,
      name: `${savedProject.name} Board`,
      description: null,
      isDefault: true,
      createdById: userId,
    });
    const savedBoard = await this.boardRepo.save(defaultBoard);

    const savedColumns: BoardColumn[] = [];
    for (const col of DEFAULT_BOARD_COLUMNS) {
      const column = this.boardColumnRepo.create({
        boardId: savedBoard.id,
        name: col.name,
        type: col.type,
        color: col.color,
        position: col.position,
      });
      savedColumns.push(await this.boardColumnRepo.save(column));
    }

    return savedProject;
  }

  // GET ORGANIZATION PROJECTS
  public async getOrganizationProjects(
    organizationId: string,
    userId: string,
    query: ProjectQueryDto,
  ) {
    // 1. Check organization membership
    const membership = await this.organizationMemberRepo.findOne({
      where: {
        organizationId,
        userId,
      },
    });

    if (!membership) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    // 2. Create query builder
    const queryBuilder = this.projectRepo
      .createQueryBuilder('project')
      .where('project.organizationId = :organizationId', {
        organizationId,
      });

    // 3. OWNER and ADMIN can see all projects
    // MEMBER can see only assigned projects
    if (
      membership.role !== OrganizationRole.OWNER &&
      membership.role !== OrganizationRole.ADMIN
    ) {
      queryBuilder.innerJoin(
        ProjectMember,
        'projectMember',
        `projectMember.projectId = project.id
         AND projectMember.userId = :userId`,
        { userId },
      );
    }

    // 4. Search
    if (query.search) {
      queryBuilder.andWhere(
        '(project.name ILIKE :search OR project.description ILIKE :search)',
        {
          search: `%${query.search}%`,
        },
      );
    }

    // 5. Filter by status
    if (query.status) {
      queryBuilder.andWhere('project.status = :status', {
        status: query.status,
      });
    }

    // 6. Filter by priority
    if (query.priority) {
      queryBuilder.andWhere('project.priority = :priority', {
        priority: query.priority,
      });
    }

    // 7. Pagination
    const page = query.page || 1;
    const limit = query.limit || 10;

    queryBuilder
      .orderBy('project.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    // 8. Get projects
    const [projects, total] = await queryBuilder.getManyAndCount();

    return {
      data: projects,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // GET SHARED WITH ME PROJECTS
  public async getSharedWithMeProjects(
    userId: string,
    query?: { page?: number; limit?: number },
  ) {
    const hasPagination =
      query?.page !== undefined || query?.limit !== undefined;
    const page = hasPagination
      ? Math.max(1, Math.floor(Number(query?.page) || 1))
      : 1;
    const limit = hasPagination
      ? Math.min(100, Math.max(1, Math.floor(Number(query?.limit) || 9)))
      : 100;

    let shared: ProjectMember[];
    let total: number;

    if (typeof this.projectMemberRepo.createQueryBuilder === 'function') {
      const qb = this.projectMemberRepo
        .createQueryBuilder('pm')
        .innerJoinAndSelect('pm.project', 'project')
        .innerJoinAndSelect('project.organization', 'organization')
        .where('pm.userId = :userId', { userId })
        .andWhere('organization.workspaceType = :personalType', {
          personalType: WorkspaceType.PERSONAL,
        })
        .andWhere('organization.ownerId != :userId', { userId })
        .orderBy('pm.joinedAt', 'DESC');

      if (hasPagination) {
        qb.skip((page - 1) * limit).take(limit);
        [shared, total] = await qb.getManyAndCount();
      } else {
        shared = await qb.getMany();
        total = shared.length;
      }
    } else {
      const memberships = await this.projectMemberRepo.find({
        where: { userId },
        relations: {
          project: {
            organization: true,
          },
        },
        order: { joinedAt: 'DESC' },
      });

      const allShared = memberships.filter((pm) => {
        const org = pm.project?.organization;
        if (!pm.project || !org) return false;
        return (
          org.workspaceType === WorkspaceType.PERSONAL && org.ownerId !== userId
        );
      });
      total = allShared.length;
      shared = hasPagination
        ? allShared.slice((page - 1) * limit, page * limit)
        : allShared;
    }

    const effectiveLimit = hasPagination ? limit : Math.max(1, total);

    return {
      data: shared.map((pm) => ({
        id: pm.project.id,
        organizationId: pm.project.organizationId,
        workspaceName: pm.project.organization.name,
        workspaceType: pm.project.organization.workspaceType,
        ownerId: pm.project.organization.ownerId,
        name: pm.project.name,
        description: pm.project.description,
        status: pm.project.status,
        priority: pm.project.priority,
        startDate: pm.project.startDate,
        dueDate: pm.project.dueDate,
        archivedAt: pm.project.archivedAt,
        role: pm.role,
        canRead: pm.canRead,
        canCreate: pm.canCreate,
        canEdit: pm.canEdit,
        canDelete: pm.canDelete,
        joinedAt: pm.joinedAt,
      })),
      pagination: {
        total,
        page,
        limit: effectiveLimit,
        totalPages: Math.max(1, Math.ceil(total / effectiveLimit)),
      },
    };
  }

  // GET PERSONAL COLLABORATORS
  public async getPersonalCollaborators(userId: string, search?: string) {
    const trimmedSearch = search?.trim();

    const rows = await this.projectMemberRepo
      .createQueryBuilder('pm')
      .innerJoin('pm.project', 'project')
      .innerJoin('project.organization', 'organization')
      .innerJoin('pm.user', 'user')
      .where('organization.ownerId = :userId', { userId })
      .andWhere('organization.workspaceType = :workspaceType', {
        workspaceType: WorkspaceType.PERSONAL,
      })
      .andWhere('pm.userId != :userId', { userId })
      .andWhere(
        trimmedSearch
          ? '(user.name ILIKE :search OR user.email ILIKE :search)'
          : '1 = 1',
        trimmedSearch ? { search: `%${trimmedSearch}%` } : {},
      )
      .select([
        'user.id AS id',
        'user.name AS name',
        'user.email AS email',
      ])
      .distinct(true)
      .orderBy('user.name', 'ASC')
      .limit(100)
      .getRawMany<{ id: string; name: string; email: string }>();

    return { data: rows };
  }

  // GET PROJECT BY ID
  public async getProjectById(projectId: string, userId: string) {
    if (this.projectAccessService) {
      const ctx = await this.projectAccessService.assertCanReadProject(projectId, userId);
      return ctx.project;
    }

    // 1. Find project
    const project = await this.projectRepo.findOne({
      where: {
        id: projectId,
      },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    // 2. Check organization membership
    const membership = await this.organizationMemberRepo.findOne({
      where: {
        organizationId: project.organizationId,
        userId,
      },
    });

    if (!membership) {
      throw new ForbiddenException(
        'You are not allowed to access this project',
      );
    }

    // 3. OWNER and ADMIN can access all projects
    if (
      membership.role === OrganizationRole.OWNER ||
      membership.role === OrganizationRole.ADMIN
    ) {
      return project;
    }

    // 4. Other members must be assigned to project
    const projectMembership = await this.projectMemberRepo.findOne({
      where: {
        projectId,
        userId,
      },
    });

    if (!projectMembership) {
      throw new ForbiddenException('You are not a member of this project');
    }

    return project;
  }

  // UPDATE PROJECT
  public async updateProject(
    projectId: string,
    userId: string,
    dto: UpdateProjectDto,
  ) {
    let project: Project;
    if (this.projectAccessService) {
      const ctx = await this.projectAccessService.resolveContext(projectId, userId);
      if (ctx.isPersonal) {
        const canManagePersonal =
          ctx.isPersonalOwner ||
          (ctx.projectMembership &&
            [ProjectRole.MANAGER, ProjectRole.ADMIN].includes(
              ctx.projectMembership.role,
            ));
        if (!canManagePersonal) {
          throw new ForbiddenException(
            'Only personal project owner or Manager/Admin can update this project',
          );
        }
      } else if (
        !ctx.orgMembership ||
        ![OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(
          ctx.orgMembership.role,
        )
      ) {
        throw new ForbiddenException(
          'Only organization Owner and Admin can update projects',
        );
      }
      project = ctx.project;
    } else {
      const found = await this.projectRepo.findOne({ where: { id: projectId } });
      if (!found) {
        throw new NotFoundException('Project not found');
      }
      const membership = await this.organizationMemberRepo.findOne({
        where: { organizationId: found.organizationId, userId },
      });
      if (!membership) {
        throw new ForbiddenException('You are not allowed to update this project');
      }
      if (
        membership.role !== OrganizationRole.OWNER &&
        membership.role !== OrganizationRole.ADMIN
      ) {
        throw new ForbiddenException(
          'Only organization Owner and Admin can update projects',
        );
      }
      project = found;
    }

    // 4. Validate dates
    const startDate =
      dto.startDate !== undefined
        ? dto.startDate
          ? new Date(dto.startDate)
          : null
        : project.startDate;

    const dueDate =
      dto.dueDate !== undefined
        ? dto.dueDate
          ? new Date(dto.dueDate)
          : null
        : project.dueDate;

    if (startDate && dueDate && dueDate < startDate) {
      throw new BadRequestException(
        'Due date cannot be earlier than start date',
      );
    }

    // 5. Update project
    if (dto.name !== undefined) project.name = dto.name;
    if (dto.description !== undefined) project.description = dto.description;
    if (dto.coverImageUrl !== undefined) {
      project.coverImageUrl = dto.coverImageUrl;
    }
    if (dto.status !== undefined) project.status = dto.status;
    if (dto.priority !== undefined) project.priority = dto.priority;
    project.startDate = startDate;
    project.dueDate = dueDate;
    if (dto.archived !== undefined) {
      project.archivedAt = dto.archived ? new Date() : null;
    }

    // 6. Save
    return this.projectRepo.save(project);
  }

  // DELETE PROJECT
  public async deleteProject(projectId: string, userId: string) {
    let project: Project;
    if (this.projectAccessService) {
      const ctx = await this.projectAccessService.assertCanDeleteProject(
        projectId,
        userId,
      );
      project = ctx.project;
    } else {
      const found = await this.projectRepo.findOne({ where: { id: projectId } });
      if (!found) {
        throw new NotFoundException('Project not found');
      }
      const membership = await this.organizationMemberRepo.findOne({
        where: { organizationId: found.organizationId, userId },
      });
      if (!membership) {
        throw new ForbiddenException('You are not allowed to delete this project');
      }
      if (
        membership.role !== OrganizationRole.OWNER &&
        membership.role !== OrganizationRole.ADMIN
      ) {
        throw new ForbiddenException(
          'Only organization Owner and Admin can delete projects',
        );
      }
      project = found;
    }

    // 4. Delete project
    await this.projectRepo.remove(project);

    return {
      message: 'Project deleted successfully',
    };
  }
}
