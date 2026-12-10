import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';
import {
  Organization,
  WorkspaceType,
} from '../organizations/entities/organization.entity.js';
import { ProjectMember, ProjectRole } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';

export interface ProjectAccessContext {
  project: Project;
  organization: Organization;
  orgMembership: OrganizationMember | null;
  projectMembership: ProjectMember | null;
  isPersonal: boolean;
  isPersonalOwner: boolean;
}

@Injectable()
export class ProjectAccessService {
  constructor(
    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,

    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,

    @InjectRepository(OrganizationMember)
    private readonly orgMemberRepo: Repository<OrganizationMember>,

    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo: Repository<ProjectMember>,
  ) {}

  async resolveContext(
    projectId: string,
    userId: string,
  ): Promise<ProjectAccessContext> {
    const [project, projectMembership] = await Promise.all([
      this.projectRepo.findOne({
        where: { id: projectId },
        relations: { organization: true },
      }),
      this.projectMemberRepo.findOne({
        where: { projectId, userId },
      }),
    ]);
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const organization =
      project.organization ??
      (await this.orgRepo.findOne({
        where: { id: project.organizationId },
      }));
    if (!organization) {
      throw new NotFoundException('Workspace not found');
    }

    const orgMembership = await this.orgMemberRepo.findOne({
      where: { organizationId: organization.id, userId },
    });

    const isPersonal = organization.workspaceType === WorkspaceType.PERSONAL;
    const isPersonalOwner = isPersonal && organization.ownerId === userId;

    return {
      project,
      organization,
      orgMembership,
      projectMembership,
      isPersonal,
      isPersonalOwner,
    };
  }

  async assertCanReadProject(
    projectId: string,
    userId: string,
  ): Promise<ProjectAccessContext> {
    const ctx = await this.resolveContext(projectId, userId);

    if (ctx.isPersonal) {
      if (ctx.isPersonalOwner || ctx.projectMembership) {
        return ctx;
      }
      throw new ForbiddenException('You do not have access to this project');
    }

    if (!ctx.orgMembership) {
      throw new ForbiddenException('You are not allowed to access this project');
    }

    if (
      [OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(
        ctx.orgMembership.role,
      )
    ) {
      return ctx;
    }

    if (!ctx.projectMembership) {
      throw new ForbiddenException('You are not a member of this project');
    }

    return ctx;
  }

  async assertCanManageBoardsOrMembers(
    projectId: string,
    userId: string,
    errorMessage = 'You do not have permission to manage this project',
  ): Promise<ProjectAccessContext> {
    const ctx = await this.resolveContext(projectId, userId);

    if (ctx.isPersonal) {
      if (
        ctx.isPersonalOwner ||
        (ctx.projectMembership &&
          [ProjectRole.MANAGER, ProjectRole.ADMIN].includes(
            ctx.projectMembership.role,
          ))
      ) {
        return ctx;
      }
      throw new ForbiddenException(errorMessage);
    }

    if (!ctx.orgMembership) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    if (
      [OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(
        ctx.orgMembership.role,
      )
    ) {
      return ctx;
    }

    if (
      ctx.projectMembership &&
      [ProjectRole.MANAGER, ProjectRole.ADMIN].includes(
        ctx.projectMembership.role,
      )
    ) {
      return ctx;
    }

    throw new ForbiddenException(errorMessage);
  }

  async assertCanWriteTasks(
    projectId: string,
    userId: string,
  ): Promise<ProjectAccessContext> {
    const ctx = await this.resolveContext(projectId, userId);

    if (ctx.isPersonal) {
      if (
        ctx.isPersonalOwner ||
        (ctx.projectMembership &&
          [ProjectRole.MANAGER, ProjectRole.ADMIN, ProjectRole.MEMBER].includes(
            ctx.projectMembership.role,
          ))
      ) {
        return ctx;
      }
      throw new ForbiddenException(
        'Only project members or managers/admins can manage tasks',
      );
    }

    if (!ctx.orgMembership) {
      throw new ForbiddenException(
        'You are not a member of this project organization',
      );
    }

    if (
      [OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(
        ctx.orgMembership.role,
      )
    ) {
      return ctx;
    }

    if (
      ctx.projectMembership &&
      [ProjectRole.MANAGER, ProjectRole.ADMIN, ProjectRole.MEMBER].includes(
        ctx.projectMembership.role,
      )
    ) {
      return ctx;
    }

    throw new ForbiddenException(
      'Only project members, managers/admins, or organization owners/admins can manage tasks',
    );
  }

  async assertCanDeleteProject(
    projectId: string,
    userId: string,
  ): Promise<ProjectAccessContext> {
    const ctx = await this.resolveContext(projectId, userId);

    if (ctx.isPersonal) {
      if (ctx.isPersonalOwner) {
        return ctx;
      }
      throw new ForbiddenException(
        'Only the personal workspace owner can delete this project',
      );
    }

    if (
      !ctx.orgMembership ||
      ![OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(
        ctx.orgMembership.role,
      )
    ) {
      throw new ForbiddenException(
        'Only organization Owner and Admin can delete projects',
      );
    }

    return ctx;
  }
}
