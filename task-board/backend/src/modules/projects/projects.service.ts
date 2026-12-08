import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Project } from './entities/project.entity.js';

import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';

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
        'Only organization Owner and Admin can create projects',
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

  // GET PROJECT BY ID
  public async getProjectById(projectId: string, userId: string) {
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
        'You are not allowed to update this project',
      );
    }

    // 3. Only Owner and Admin can update
    if (
      membership.role !== OrganizationRole.OWNER &&
      membership.role !== OrganizationRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Only organization Owner and Admin can update projects',
      );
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
        'You are not allowed to delete this project',
      );
    }

    // 3. Only Owner and Admin can delete
    if (
      membership.role !== OrganizationRole.OWNER &&
      membership.role !== OrganizationRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Only organization Owner and Admin can delete projects',
      );
    }

    // 4. Delete project
    await this.projectRepo.remove(project);

    return {
      message: 'Project deleted successfully',
    };
  }
}
