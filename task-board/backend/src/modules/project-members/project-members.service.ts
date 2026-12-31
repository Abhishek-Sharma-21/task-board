import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Optional,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  ProjectMember,
  ProjectRole,
} from '../projects/entities/project-member.entity.js';

import { Project } from '../projects/entities/project.entity.js';

import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';

import { UserEntity } from '../user/entities/user.entity.js';

import { AddProjectMemberDto } from './dtos/add-project-member.dto.js';
import { ProjectMemberQueryDto } from './dtos/project-member-query.dto.js';
import { UpdateProjectMemberRoleDto } from './dtos/update-project-member-role.dto.js';
import { ProjectPermissionsDto } from './dtos/project-permissions.dto.js';
import { ProjectAccessService } from '../projects/project-access.service.js';
import { NotificationCategory } from '../notifications/notification.constants.js';
import { NotificationsService } from '../notifications/notifications.service.js';

@Injectable()
export class ProjectMembersService {
  constructor(
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo: Repository<ProjectMember>,

    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,

    @InjectRepository(OrganizationMember)
    private readonly organizationMemberRepo: Repository<OrganizationMember>,

    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,

    @Optional()
    private readonly notificationsService?: NotificationsService,

    @Optional()
    private readonly projectAccessService?: ProjectAccessService,
  ) {}

  // Find project
  private async findProject(projectId: string): Promise<Project> {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    return project;
  }

  // Check whether user can view project members
  private async checkViewPermission(
    project: Project,
    userId: string,
  ): Promise<void> {
    if (this.projectAccessService) {
      await this.projectAccessService.assertCanReadProject(project.id, userId);
      return;
    }
    const organizationMember = await this.organizationMemberRepo.findOne({
      where: {
        organizationId: project.organizationId,
        userId,
      },
    });

    if (!organizationMember) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    // Organization OWNER and ADMIN can view all project members
    if (
      organizationMember.role === OrganizationRole.OWNER ||
      organizationMember.role === OrganizationRole.ADMIN
    ) {
      return;
    }

    // Other organization members must belong to this project
    const projectMember = await this.projectMemberRepo.findOne({
      where: {
        projectId: project.id,
        userId,
      },
    });

    if (!projectMember) {
      throw new ForbiddenException('You do not have access to this project');
    }
  }

  // Check whether user can manage project members
  private async checkManagePermission(
    project: Project,
    userId: string,
  ): Promise<void> {
    if (this.projectAccessService) {
      await this.projectAccessService.assertCanManageBoardsOrMembers(
        project.id,
        userId,
        'You do not have permission to manage project members',
      );
      return;
    }
    const organizationMember = await this.organizationMemberRepo.findOne({
      where: {
        organizationId: project.organizationId,
        userId,
      },
    });

    if (!organizationMember) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    // Organization OWNER and ADMIN can manage all projects
    if (
      organizationMember.role === OrganizationRole.OWNER ||
      organizationMember.role === OrganizationRole.ADMIN
    ) {
      return;
    }

    const projectMember = await this.projectMemberRepo.findOne({
      where: {
        projectId: project.id,
        userId,
      },
    });

    // Only project MANAGER and ADMIN can manage members
    if (
      !projectMember ||
      ![ProjectRole.MANAGER, ProjectRole.ADMIN].includes(projectMember.role)
    ) {
      throw new ForbiddenException(
        'You do not have permission to manage project members',
      );
    }
  }

  // Return safe member data without exposing password
  private formatMember(member: ProjectMember) {
    return {
      id: member.id,
      projectId: member.projectId,
      userId: member.userId,
      role: member.role,
      canRead: member.canRead,
      canCreate: member.canCreate,
      canEdit: member.canEdit,
      canDelete: member.canDelete,
      joinedAt: member.joinedAt,
      user: member.user
        ? {
            id: member.user.id,
            name: member.user.name,
            email: member.user.email,
          }
        : null,
    };
  }

  // Add project member
  async addProjectMember(
    projectId: string,
    currentUserId: string,
    dto: AddProjectMemberDto,
  ) {
    const project = await this.findProject(projectId);

    await this.checkManagePermission(project, currentUserId);
    const ctx = this.projectAccessService
      ? await this.projectAccessService.resolveContext(projectId, currentUserId)
      : null;
    if (ctx?.isPersonal) {
      throw new BadRequestException(
        'Personal project members must accept an invitation before being added',
      );
    }

    if (!dto.userId && !dto.email) {
      throw new BadRequestException('Please provide either userId or email');
    }

    // Resolve email to user if userId is not provided
    let userId = dto.userId;

    if (dto.email && !userId) {
      const userByEmail = await this.userRepo.findOne({
        where: { email: dto.email },
      });

      if (!userByEmail) {
        throw new NotFoundException('User not found');
      }

      userId = userByEmail.id;
    }

    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Target user must belong to the same organization ONLY for Organization workspaces
    if (!ctx || !ctx.isPersonal) {
      const organizationMember = await this.organizationMemberRepo.findOne({
        where: {
          organizationId: project.organizationId,
          userId,
        },
      });

      if (!organizationMember) {
        throw new BadRequestException(
          'User is not a member of this organization',
        );
      }
    }

    // Prevent duplicate project membership
    const existingMember = await this.projectMemberRepo.findOne({
      where: {
        projectId,
        userId,
      },
    });

    if (existingMember) {
      throw new ConflictException('User is already a member of this project');
    }

    const projectMember = this.projectMemberRepo.create({
      projectId,
      userId,
      role: ProjectRole.MEMBER,
    });

    const savedMember = await this.projectMemberRepo.save(projectMember);

    // Load user relation for safe response
    const memberWithUser = await this.projectMemberRepo.findOne({
      where: { id: savedMember.id },
      relations: { user: true },
    });

    if (!memberWithUser) {
      throw new NotFoundException('Project member not found');
    }

    if (this.notificationsService) {
      const [projectAdmins, orgAdmins] = await Promise.all([
        this.projectMemberRepo.find({
          where: {
            projectId,
          },
        }),
        this.organizationMemberRepo.find({
          where: {
            organizationId: project.organizationId,
          },
        }),
      ]);
      const joinedName = memberWithUser.user?.name || memberWithUser.user?.email || 'A member';
      await this.notificationsService.emitToUsers({
        actorId: currentUserId,
        recipientIds: [memberWithUser.userId],
        organizationId: project.organizationId,
        projectId,
        type: NotificationCategory.PROJECT_INVITATION,
        title: `Added to project ${project.name}`,
        message: `You were added to project "${project.name}".`,
        actionUrl: `/organizations/${project.organizationId}/projects/${projectId}`,
      });
      await this.notificationsService.emitToUsers({
        actorId: currentUserId,
        recipientIds: [
          ...projectAdmins
            .filter((pm) => [ProjectRole.MANAGER, ProjectRole.ADMIN].includes(pm.role))
            .map((pm) => pm.userId),
          ...orgAdmins
            .filter((om) => [OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(om.role))
            .map((om) => om.userId),
        ].filter((id) => id !== memberWithUser.userId),
        organizationId: project.organizationId,
        projectId,
        type: NotificationCategory.MEMBER_JOINED_PROJECT,
        title: `New member in ${project.name}`,
        message: `${joinedName} joined project "${project.name}".`,
        actionUrl: `/organizations/${project.organizationId}/projects/${projectId}`,
      });
    }

    return this.formatMember(memberWithUser);
  }

  async updateMemberPermissions(
    projectId: string,
    userId: string,
    currentUserId: string,
    dto: ProjectPermissionsDto,
  ) {
    const project = await this.findProject(projectId);
    await this.checkManagePermission(project, currentUserId);

    const context = this.projectAccessService
      ? await this.projectAccessService.resolveContext(projectId, currentUserId)
      : null;
    if (!context?.isPersonal) {
      throw new BadRequestException(
        'Custom member permissions are only available for personal projects',
      );
    }
    if (!dto.canRead) {
      throw new BadRequestException(
        'Project collaborators must have read access',
      );
    }
    if (userId === context.organization.ownerId) {
      throw new BadRequestException(
        'The personal project owner permissions cannot be changed',
      );
    }

    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
      relations: { user: true },
    });
    if (!member) {
      throw new NotFoundException('Project member not found');
    }

    Object.assign(member, dto);
    const updatedMember = await this.projectMemberRepo.save(member);
    return this.formatMember(updatedMember);
  }

  // Get project members
  async getProjectMembers(
    projectId: string,
    currentUserId: string,
    query: ProjectMemberQueryDto,
  ) {
    const project = await this.findProject(projectId);

    // User must be organization OWNER/ADMIN or project member
    await this.checkViewPermission(project, currentUserId);

    const page = query.page || 1;
    const limit = query.limit || 10;

    const queryBuilder = this.projectMemberRepo
      .createQueryBuilder('projectMember')
      .leftJoinAndSelect('projectMember.user', 'user')
      .where('projectMember.projectId = :projectId', {
        projectId,
      });

    if (query.search) {
      queryBuilder.andWhere(
        '(user.name ILIKE :search OR user.email ILIKE :search)',
        {
          search: `%${query.search}%`,
        },
      );
    }

    if (query.role) {
      queryBuilder.andWhere('projectMember.role = :role', {
        role: query.role,
      });
    }

    queryBuilder
      .orderBy('projectMember.joinedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [members, total] = await queryBuilder.getManyAndCount();

    return {
      data: members.map((member) => this.formatMember(member)),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Update project member role
  async updateMemberRole(
    projectId: string,
    userId: string,
    currentUserId: string,
    dto: UpdateProjectMemberRoleDto,
  ) {
    const project = await this.findProject(projectId);

    await this.checkManagePermission(project, currentUserId);

    const projectMember = await this.projectMemberRepo.findOne({
      where: {
        projectId,
        userId,
      },
    });

    if (!projectMember) {
      throw new NotFoundException('Project member not found');
    }

    if (projectMember.userId === currentUserId) {
      throw new BadRequestException('You cannot change your own project role');
    }

    // Prevent removing the last MANAGER role
    if (
      projectMember.role === ProjectRole.MANAGER &&
      dto.role !== ProjectRole.MANAGER
    ) {
      const managerCount = await this.projectMemberRepo.count({
        where: {
          projectId,
          role: ProjectRole.MANAGER,
        },
      });

      if (managerCount <= 1) {
        throw new BadRequestException('Project must have at least one manager');
      }
    }

    projectMember.role = dto.role;

    const updatedMember = await this.projectMemberRepo.save(projectMember);

    const memberWithUser = await this.projectMemberRepo.findOne({
      where: { id: updatedMember.id },
      relations: { user: true },
    });

    if (!memberWithUser) {
      throw new NotFoundException('Project member not found');
    }

    return this.formatMember(memberWithUser);
  }

  // Remove project member
  async removeProjectMember(
    projectId: string,
    userId: string,
    currentUserId: string,
  ) {
    const project = await this.findProject(projectId);

    await this.checkManagePermission(project, currentUserId);

    const projectMember = await this.projectMemberRepo.findOne({
      where: {
        projectId,
        userId,
      },
    });

    if (!projectMember) {
      throw new NotFoundException('Project member not found');
    }

    // Prevent removing the last MANAGER
    if (projectMember.role === ProjectRole.MANAGER) {
      const managerCount = await this.projectMemberRepo.count({
        where: {
          projectId,
          role: ProjectRole.MANAGER,
        },
      });

      if (managerCount <= 1) {
        throw new BadRequestException('Cannot remove the last project manager');
      }
    }

    await this.projectMemberRepo.remove(projectMember);

    return {
      message: 'Project member removed successfully',
    };
  }
}
