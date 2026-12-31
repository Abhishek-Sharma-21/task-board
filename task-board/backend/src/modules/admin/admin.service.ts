import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserEntity } from '../user/entities/user.entity.js';
import { RefreshToken } from '../auth/entities/refresh-token.entity.js';
import {
  Organization,
  WorkspaceType,
} from '../organizations/entities/organization.entity.js';
import { OrganizationMember } from '../organizations/entities/organization-member.entity.js';
import { Project, ProjectStatus } from '../projects/entities/project.entity.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { Task, TaskPriority } from '../tasks/entities/task.entity.js';
import { AiConversation } from '../ai/entities/ai-conversation.entity.js';
import { AiMessage, AiMessageRole } from '../ai/entities/ai-message.entity.js';
import {
  AdminOrganizationsQueryDto,
  AdminPaginationQueryDto,
  AdminProjectsQueryDto,
  AdminUsersQueryDto,
  AdminUsersSort,
  AdminUsersStatusFilter,
  AdminUsersVerifiedFilter,
} from './dto/admin-query.dto.js';
import { UpdateAdminUserDto } from './dto/update-admin-user.dto.js';

function escapeLike(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function buildMeta(total: number, page: number, limit: number) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepo: Repository<RefreshToken>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(OrganizationMember)
    private readonly orgMemberRepo: Repository<OrganizationMember>,
    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo: Repository<ProjectMember>,
    @InjectRepository(Task)
    private readonly taskRepo: Repository<Task>,
    @InjectRepository(AiConversation)
    private readonly aiConversationRepo: Repository<AiConversation>,
    @InjectRepository(AiMessage)
    private readonly aiMessageRepo: Repository<AiMessage>,
  ) {}

  async getOverview() {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);

    const [
      totalUsers,
      verifiedUsers,
      newUsersLast7Days,
      newUsersLast30Days,
      totalOrganizations,
      orgWorkspaces,
      personalWorkspaces,
      totalProjects,
      archivedProjects,
      projectStatusRows,
      totalTasks,
      completedTasks,
      overdueTasks,
      urgentTasks,
      highPriorityTasks,
      totalAiConversations,
      totalAiMessages,
      aiMessagesLast7Days,
      recentUsers,
      recentOrganizations,
      recentConversations,
    ] = await Promise.all([
      this.userRepo.count(),
      this.userRepo.count({ where: { isEmailVerified: true } }),
      this.userRepo
        .createQueryBuilder('u')
        .where('u.createdAt >= :since', { since: sevenDaysAgo })
        .getCount(),
      this.userRepo
        .createQueryBuilder('u')
        .where('u.createdAt >= :since', { since: thirtyDaysAgo })
        .getCount(),
      this.orgRepo.count(),
      this.orgRepo.count({ where: { workspaceType: WorkspaceType.ORGANIZATION } }),
      this.orgRepo.count({ where: { workspaceType: WorkspaceType.PERSONAL } }),
      this.projectRepo.count(),
      this.projectRepo
        .createQueryBuilder('p')
        .where('p.archivedAt IS NOT NULL')
        .getCount(),
      this.projectRepo
        .createQueryBuilder('p')
        .select('p.status', 'status')
        .addSelect('COUNT(*)::int', 'count')
        .groupBy('p.status')
        .getRawMany<{ status: ProjectStatus; count: number }>(),
      this.taskRepo.count(),
      this.taskRepo
        .createQueryBuilder('t')
        .where('t.completedAt IS NOT NULL')
        .getCount(),
      this.taskRepo
        .createQueryBuilder('t')
        .where('t.completedAt IS NULL')
        .andWhere('t.dueDate IS NOT NULL')
        .andWhere('t.dueDate < CURRENT_DATE')
        .getCount(),
      this.taskRepo.count({ where: { priority: TaskPriority.URGENT } }),
      this.taskRepo.count({ where: { priority: TaskPriority.HIGH } }),
      this.aiConversationRepo.count(),
      this.aiMessageRepo.count(),
      this.aiMessageRepo
        .createQueryBuilder('m')
        .where('m.createdAt >= :since', { since: sevenDaysAgo })
        .getCount(),
      this.userRepo.find({
        select: {
          id: true,
          name: true,
          email: true,
          platformRole: true,
          isEmailVerified: true,
          createdAt: true,
        },
        order: { createdAt: 'DESC' },
        take: 5,
      }),
      this.orgRepo.find({
        relations: { owner: true },
        select: {
          id: true,
          name: true,
          workspaceType: true,
          createdAt: true,
          owner: { id: true, name: true, email: true },
        },
        order: { createdAt: 'DESC' },
        take: 5,
      }),
      this.aiConversationRepo.find({
        relations: { user: true },
        select: {
          id: true,
          title: true,
          createdAt: true,
          updatedAt: true,
          user: { id: true, name: true, email: true },
        },
        order: { updatedAt: 'DESC' },
        take: 5,
      }),
    ]);

    const projectsByStatus: Record<string, number> = {
      [ProjectStatus.PLANNING]: 0,
      [ProjectStatus.ACTIVE]: 0,
      [ProjectStatus.ON_HOLD]: 0,
      [ProjectStatus.COMPLETED]: 0,
      [ProjectStatus.CANCELLED]: 0,
    };
    for (const row of projectStatusRows) {
      projectsByStatus[row.status] = Number(row.count);
    }

    return {
      kpis: {
        users: {
          total: totalUsers,
          verified: verifiedUsers,
          unverified: Math.max(0, totalUsers - verifiedUsers),
          newLast7Days: newUsersLast7Days,
          newLast30Days: newUsersLast30Days,
        },
        organizations: {
          total: totalOrganizations,
          organizationType: orgWorkspaces,
          personalType: personalWorkspaces,
        },
        projects: {
          total: totalProjects,
          archived: archivedProjects,
          active: projectsByStatus[ProjectStatus.ACTIVE],
          byStatus: projectsByStatus,
        },
        tasks: {
          total: totalTasks,
          completed: completedTasks,
          open: Math.max(0, totalTasks - completedTasks),
          overdue: overdueTasks,
          urgent: urgentTasks,
          highPriority: highPriorityTasks,
        },
        ai: {
          totalConversations: totalAiConversations,
          totalMessages: totalAiMessages,
          messagesLast7Days: aiMessagesLast7Days,
        },
      },
      recent: {
        users: recentUsers,
        organizations: recentOrganizations,
        aiConversations: recentConversations,
      },
    };
  }

  async listUsers(query: AdminUsersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.userRepo
      .createQueryBuilder('u')
      .select([
        'u.id',
        'u.name',
        'u.email',
        'u.platformRole',
        'u.isEmailVerified',
        'u.isActive',
        'u.avatarUrl',
        'u.createdAt',
        'u.updatedAt',
      ]);

    if (query.search) {
      const pattern = `%${escapeLike(query.search)}%`;
      qb.andWhere(
        `(u.name ILIKE :pattern ESCAPE '\\' OR u.email ILIKE :pattern ESCAPE '\\')`,
        { pattern },
      );
    }

    if (query.verified === AdminUsersVerifiedFilter.TRUE) {
      qb.andWhere('u.isEmailVerified = true');
    } else if (query.verified === AdminUsersVerifiedFilter.FALSE) {
      qb.andWhere('u.isEmailVerified = false');
    }

    if (query.status === AdminUsersStatusFilter.ACTIVE) {
      qb.andWhere('u.isActive = true');
    } else if (query.status === AdminUsersStatusFilter.INACTIVE) {
      qb.andWhere('u.isActive = false');
    }

    if (query.sort === AdminUsersSort.OLDEST) {
      qb.orderBy('u.createdAt', 'ASC');
    } else if (query.sort === AdminUsersSort.NAME) {
      qb.orderBy('u.name', 'ASC');
    } else {
      qb.orderBy('u.createdAt', 'DESC');
    }

    qb.skip((page - 1) * limit).take(limit);
    const [users, total] = await qb.getManyAndCount();
    const userIds = users.map((u) => u.id);

    const orgMembershipsByUser = new Map<
      string,
      Array<{
        id: string;
        name: string;
        workspaceType: WorkspaceType;
        role: string;
      }>
    >();
    const personalProjectCounts = new Map<string, number>();
    const orgProjectCounts = new Map<string, number>();
    const taskCounts = new Map<string, number>();
    const aiCounts = new Map<string, number>();

    if (userIds.length > 0) {
      const [orgMemberRows, projBreakdownRows, taskRows, aiRows] =
        await Promise.all([
          this.orgMemberRepo.find({
            where: { userId: In(userIds) },
            relations: { organization: true },
            order: { joinedAt: 'ASC' },
          }),
          this.projectMemberRepo
            .createQueryBuilder('pm')
            .innerJoin('pm.project', 'p')
            .innerJoin('p.organization', 'o')
            .select('pm.userId', 'userId')
            .addSelect('o.workspaceType', 'workspaceType')
            .addSelect('COUNT(*)::int', 'count')
            .where('pm.userId IN (:...userIds)', { userIds })
            .groupBy('pm.userId')
            .addGroupBy('o.workspaceType')
            .getRawMany<{
              userId: string;
              workspaceType: WorkspaceType;
              count: number;
            }>(),
          this.taskRepo
            .createQueryBuilder('t')
            .select('t.createdById', 'userId')
            .addSelect('COUNT(*)::int', 'count')
            .where('t.createdById IN (:...userIds)', { userIds })
            .groupBy('t.createdById')
            .getRawMany<{ userId: string; count: number }>(),
          this.aiConversationRepo
            .createQueryBuilder('ac')
            .select('ac.userId', 'userId')
            .addSelect('COUNT(*)::int', 'count')
            .where('ac.userId IN (:...userIds)', { userIds })
            .groupBy('ac.userId')
            .getRawMany<{ userId: string; count: number }>(),
        ]);

      for (const m of orgMemberRows) {
        if (!m.organization) continue;
        const list = orgMembershipsByUser.get(m.userId) ?? [];
        list.push({
          id: m.organization.id,
          name: m.organization.name,
          workspaceType: m.organization.workspaceType,
          role: m.role,
        });
        orgMembershipsByUser.set(m.userId, list);
      }

      for (const r of projBreakdownRows) {
        if (r.workspaceType === WorkspaceType.PERSONAL) {
          personalProjectCounts.set(r.userId, Number(r.count));
        } else {
          orgProjectCounts.set(r.userId, Number(r.count));
        }
      }
      for (const r of taskRows) taskCounts.set(r.userId, Number(r.count));
      for (const r of aiRows) aiCounts.set(r.userId, Number(r.count));
    }

    return {
      items: users.map((u) => {
        const memberships = orgMembershipsByUser.get(u.id) ?? [];
        const personalWorkspaceCount = memberships.filter(
          (m) => m.workspaceType === WorkspaceType.PERSONAL,
        ).length;
        const organizationWorkspaceCount =
          memberships.length - personalWorkspaceCount;
        const personalProjectCount = personalProjectCounts.get(u.id) ?? 0;
        const orgProjectCount = orgProjectCounts.get(u.id) ?? 0;

        return {
          id: u.id,
          name: u.name,
          email: u.email,
          platformRole: u.platformRole,
          avatarUrl: u.avatarUrl,
          isEmailVerified: u.isEmailVerified,
          isActive: u.isActive,
          createdAt: u.createdAt,
          updatedAt: u.updatedAt,
          organizationCount: memberships.length,
          organizationWorkspaceCount,
          personalWorkspaceCount,
          organizations: memberships,
          projectCount: personalProjectCount + orgProjectCount,
          personalProjectCount,
          orgProjectCount,
          tasksCreatedCount: taskCounts.get(u.id) ?? 0,
          aiConversationCount: aiCounts.get(u.id) ?? 0,
        };
      }),
      meta: buildMeta(total, page, limit),
    };
  }

  async getUserById(userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        platformRole: true,
        avatarUrl: true,
        isEmailVerified: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const [
      memberships,
      createdProjectsCount,
      createdTasksCount,
      aiConversationsCount,
      projectMemberships,
    ] = await Promise.all([
      this.orgMemberRepo.find({
        where: { userId },
        relations: { organization: true },
        order: { joinedAt: 'DESC' },
      }),
      this.projectRepo.count({ where: { createdById: userId } }),
      this.taskRepo.count({ where: { createdById: userId } }),
      this.aiConversationRepo.count({ where: { userId } }),
      this.projectMemberRepo.find({
        where: { userId },
        relations: { project: { organization: true } },
        order: { joinedAt: 'DESC' },
      }),
    ]);

    const projectCountByOrg = new Map<string, number>();
    let personalProjectsCount = 0;
    let orgProjectsCount = 0;
    for (const pm of projectMemberships) {
      if (!pm.project) continue;
      const orgId = pm.project.organizationId;
      projectCountByOrg.set(orgId, (projectCountByOrg.get(orgId) ?? 0) + 1);
      if (pm.project.organization?.workspaceType === WorkspaceType.PERSONAL) {
        personalProjectsCount += 1;
      } else {
        orgProjectsCount += 1;
      }
    }

    const organizationWorkspaceCount = memberships.filter(
      (m) => m.organization.workspaceType === WorkspaceType.ORGANIZATION,
    ).length;
    const personalWorkspaceCount =
      memberships.length - organizationWorkspaceCount;

    return {
      user,
      stats: {
        organizationsCount: memberships.length,
        organizationWorkspaceCount,
        personalWorkspaceCount,
        createdProjectsCount,
        personalProjectsCount,
        orgProjectsCount,
        totalProjectsCount: personalProjectsCount + orgProjectsCount,
        createdTasksCount,
        aiConversationsCount,
      },
      organizations: memberships.map((m) => ({
        id: m.organization.id,
        name: m.organization.name,
        workspaceType: m.organization.workspaceType,
        role: m.role,
        projectCount: projectCountByOrg.get(m.organization.id) ?? 0,
        joinedAt: m.joinedAt,
      })),
      projects: projectMemberships.map((pm) => ({
        id: pm.project.id,
        name: pm.project.name,
        status: pm.project.status,
        priority: pm.project.priority,
        role: pm.role,
        organizationId: pm.project.organizationId,
        organizationName: pm.project.organization?.name ?? 'Unknown',
        workspaceType:
          pm.project.organization?.workspaceType ?? WorkspaceType.ORGANIZATION,
        joinedAt: pm.joinedAt,
      })),
    };
  }

  async updateUser(userId: string, dto: UpdateAdminUserDto) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.isActive = dto.isActive;
    const saved = await this.userRepo.save(user);

    // Immediately terminate active sessions when an account is deactivated.
    if (!dto.isActive) {
      await this.refreshTokenRepo.delete({ user: { id: userId } });
    }

    return {
      message: dto.isActive
        ? 'User account reactivated successfully'
        : 'User account deactivated and signed out successfully',
      user: {
        id: saved.id,
        name: saved.name,
        email: saved.email,
        platformRole: saved.platformRole,
        avatarUrl: saved.avatarUrl,
        isEmailVerified: saved.isEmailVerified,
        isActive: saved.isActive,
        createdAt: saved.createdAt,
        updatedAt: saved.updatedAt,
      },
    };
  }

  async deleteUser(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const [createdProjects, createdTasks] = await Promise.all([
      this.projectRepo.count({ where: { createdById: userId } }),
      this.taskRepo.count({ where: { createdById: userId } }),
    ]);

    if (createdProjects > 0 || createdTasks > 0) {
      throw new ConflictException(
        `Cannot delete user because they created ${createdProjects} project(s) and ${createdTasks} task(s) protected by foreign key constraints.`,
      );
    }

    await this.userRepo.delete({ id: userId });
    return {
      message: 'User deleted successfully',
      deletedUser: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    };
  }

  async listOrganizations(query: AdminOrganizationsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.orgRepo
      .createQueryBuilder('o')
      .leftJoin('o.owner', 'owner')
      .select([
        'o.id',
        'o.name',
        'o.description',
        'o.workspaceType',
        'o.ownerId',
        'o.createdAt',
        'o.updatedAt',
        'owner.id',
        'owner.name',
        'owner.email',
      ]);

    if (query.search) {
      const pattern = `%${escapeLike(query.search)}%`;
      qb.andWhere(
        `(o.name ILIKE :pattern ESCAPE '\\' OR owner.email ILIKE :pattern ESCAPE '\\' OR owner.name ILIKE :pattern ESCAPE '\\')`,
        { pattern },
      );
    }

    if (query.workspaceType) {
      qb.andWhere('o.workspaceType = :workspaceType', {
        workspaceType: query.workspaceType,
      });
    }

    qb.orderBy('o.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [orgs, total] = await qb.getManyAndCount();
    const orgIds = orgs.map((o) => o.id);

    const memberCounts = new Map<string, number>();
    const projectCounts = new Map<string, number>();

    if (orgIds.length > 0) {
      const [mRows, pRows] = await Promise.all([
        this.orgMemberRepo
          .createQueryBuilder('om')
          .select('om.organizationId', 'orgId')
          .addSelect('COUNT(*)::int', 'count')
          .where('om.organizationId IN (:...orgIds)', { orgIds })
          .groupBy('om.organizationId')
          .getRawMany<{ orgId: string; count: number }>(),
        this.projectRepo
          .createQueryBuilder('p')
          .select('p.organizationId', 'orgId')
          .addSelect('COUNT(*)::int', 'count')
          .where('p.organizationId IN (:...orgIds)', { orgIds })
          .groupBy('p.organizationId')
          .getRawMany<{ orgId: string; count: number }>(),
      ]);

      for (const r of mRows) memberCounts.set(r.orgId, Number(r.count));
      for (const r of pRows) projectCounts.set(r.orgId, Number(r.count));
    }

    return {
      items: orgs.map((org) => ({
        id: org.id,
        name: org.name,
        description: org.description,
        workspaceType: org.workspaceType,
        ownerId: org.ownerId,
        owner: org.owner
          ? { id: org.owner.id, name: org.owner.name, email: org.owner.email }
          : null,
        memberCount: memberCounts.get(org.id) ?? 0,
        projectCount: projectCounts.get(org.id) ?? 0,
        createdAt: org.createdAt,
        updatedAt: org.updatedAt,
      })),
      meta: buildMeta(total, page, limit),
    };
  }

  async getOrganizationById(organizationId: string) {
    const org = await this.orgRepo.findOne({
      where: { id: organizationId },
      relations: { owner: true },
      select: {
        id: true,
        name: true,
        description: true,
        workspaceType: true,
        ownerId: true,
        createdAt: true,
        updatedAt: true,
        owner: { id: true, name: true, email: true },
      },
    });
    if (!org) {
      throw new NotFoundException('Workspace not found');
    }

    const [members, projects] = await Promise.all([
      this.orgMemberRepo.find({
        where: { organizationId },
        relations: { user: true },
        select: {
          id: true,
          role: true,
          joinedAt: true,
          user: { id: true, name: true, email: true, isEmailVerified: true },
        },
        order: { joinedAt: 'ASC' },
      }),
      this.projectRepo.find({
        where: { organizationId },
        order: { createdAt: 'DESC' },
      }),
    ]);

    const projectIds = projects.map((p) => p.id);
    const taskCounts = new Map<string, number>();
    if (projectIds.length > 0) {
      const tRows = await this.taskRepo
        .createQueryBuilder('t')
        .select('t.projectId', 'projectId')
        .addSelect('COUNT(*)::int', 'count')
        .where('t.projectId IN (:...projectIds)', { projectIds })
        .groupBy('t.projectId')
        .getRawMany<{ projectId: string; count: number }>();
      for (const r of tRows) taskCounts.set(r.projectId, Number(r.count));
    }

    return {
      organization: org,
      members,
      projects: projects.map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        priority: p.priority,
        archivedAt: p.archivedAt,
        taskCount: taskCounts.get(p.id) ?? 0,
        createdAt: p.createdAt,
      })),
    };
  }

  async listProjects(query: AdminProjectsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.projectRepo
      .createQueryBuilder('p')
      .leftJoin('p.organization', 'org')
      .leftJoin('p.createdBy', 'creator')
      .select([
        'p.id',
        'p.organizationId',
        'p.name',
        'p.description',
        'p.status',
        'p.priority',
        'p.startDate',
        'p.dueDate',
        'p.archivedAt',
        'p.createdAt',
        'p.updatedAt',
        'org.id',
        'org.name',
        'org.workspaceType',
        'creator.id',
        'creator.name',
        'creator.email',
      ]);

    if (query.search) {
      const pattern = `%${escapeLike(query.search)}%`;
      qb.andWhere(
        `(p.name ILIKE :pattern ESCAPE '\\' OR org.name ILIKE :pattern ESCAPE '\\')`,
        { pattern },
      );
    }
    if (query.status) {
      qb.andWhere('p.status = :status', { status: query.status });
    }
    if (query.priority) {
      qb.andWhere('p.priority = :priority', { priority: query.priority });
    }
    if (query.organizationId) {
      qb.andWhere('p.organizationId = :organizationId', {
        organizationId: query.organizationId,
      });
    }

    qb.orderBy('p.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [projects, total] = await qb.getManyAndCount();
    const projectIds = projects.map((p) => p.id);

    const taskCounts = new Map<string, number>();
    const memberCounts = new Map<string, number>();

    if (projectIds.length > 0) {
      const [tRows, mRows] = await Promise.all([
        this.taskRepo
          .createQueryBuilder('t')
          .select('t.projectId', 'projectId')
          .addSelect('COUNT(*)::int', 'count')
          .where('t.projectId IN (:...projectIds)', { projectIds })
          .groupBy('t.projectId')
          .getRawMany<{ projectId: string; count: number }>(),
        this.projectMemberRepo
          .createQueryBuilder('pm')
          .select('pm.projectId', 'projectId')
          .addSelect('COUNT(*)::int', 'count')
          .where('pm.projectId IN (:...projectIds)', { projectIds })
          .groupBy('pm.projectId')
          .getRawMany<{ projectId: string; count: number }>(),
      ]);
      for (const r of tRows) taskCounts.set(r.projectId, Number(r.count));
      for (const r of mRows) memberCounts.set(r.projectId, Number(r.count));
    }

    return {
      items: projects.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        status: p.status,
        priority: p.priority,
        startDate: p.startDate,
        dueDate: p.dueDate,
        archivedAt: p.archivedAt,
        organization: p.organization
          ? {
              id: p.organization.id,
              name: p.organization.name,
              workspaceType: p.organization.workspaceType,
            }
          : null,
        createdBy: p.createdBy
          ? { id: p.createdBy.id, name: p.createdBy.name, email: p.createdBy.email }
          : null,
        taskCount: taskCounts.get(p.id) ?? 0,
        memberCount: memberCounts.get(p.id) ?? 0,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
      meta: buildMeta(total, page, limit),
    };
  }

  async getAiOverview() {
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setHours(0, 0, 0, 0);
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);

    const [
      totalConversations,
      totalMessages,
      userMessages,
      assistantMessages,
      staticMessages,
      activeUsersRaw,
      dailyRaw,
      topUsersRaw,
    ] = await Promise.all([
      this.aiConversationRepo.count(),
      this.aiMessageRepo.count(),
      this.aiMessageRepo.count({ where: { role: AiMessageRole.USER } }),
      this.aiMessageRepo.count({ where: { role: AiMessageRole.ASSISTANT } }),
      this.aiMessageRepo
        .createQueryBuilder('m')
        .where(`m."metadata"->'staticResponse' IS NOT NULL`)
        .getCount(),
      this.aiConversationRepo
        .createQueryBuilder('c')
        .select('COUNT(DISTINCT c."userId")::int', 'count')
        .getRawOne<{ count: number }>(),
      this.aiMessageRepo
        .createQueryBuilder('m')
        .select(`TO_CHAR(m."createdAt", 'YYYY-MM-DD')`, 'date')
        .addSelect('COUNT(*)::int', 'count')
        .where('m.createdAt >= :since', { since: fourteenDaysAgo })
        .groupBy(`TO_CHAR(m."createdAt", 'YYYY-MM-DD')`)
        .orderBy('date', 'ASC')
        .getRawMany<{ date: string; count: number }>(),
      this.aiConversationRepo
        .createQueryBuilder('c')
        .leftJoin('c.user', 'u')
        .select('c.userId', 'userId')
        .addSelect('u.name', 'name')
        .addSelect('u.email', 'email')
        .addSelect('COUNT(*)::int', 'conversationCount')
        .groupBy('c.userId')
        .addGroupBy('u.name')
        .addGroupBy('u.email')
        .orderBy('COUNT(*)', 'DESC')
        .limit(5)
        .getRawMany<{
          userId: string;
          name: string;
          email: string;
          conversationCount: number;
        }>(),
    ]);

    const dailyMap = new Map<string, number>();
    for (const row of dailyRaw) {
      dailyMap.set(row.date, Number(row.count));
    }

    const dailyMessages: Array<{ date: string; count: number }> = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(fourteenDaysAgo.getTime() + i * 86_400_000);
      const isoDate = d.toISOString().slice(0, 10);
      dailyMessages.push({
        date: isoDate,
        count: dailyMap.get(isoDate) ?? 0,
      });
    }

    return {
      summary: {
        totalConversations,
        totalMessages,
        userMessages,
        assistantMessages,
        staticMessages,
        activeUsers: Number(activeUsersRaw?.count ?? 0),
        avgMessagesPerConversation:
          totalConversations > 0
            ? Number((totalMessages / totalConversations).toFixed(1))
            : 0,
      },
      dailyMessages,
      topUsers: topUsersRaw.map((u) => ({
        userId: u.userId,
        name: u.name ?? 'Unknown',
        email: u.email ?? '',
        conversationCount: Number(u.conversationCount),
      })),
    };
  }

  async listAiConversations(query: AdminPaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.aiConversationRepo
      .createQueryBuilder('c')
      .leftJoin('c.user', 'u')
      .select([
        'c.id',
        'c.title',
        'c.userId',
        'c.createdAt',
        'c.updatedAt',
        'u.id',
        'u.name',
        'u.email',
      ]);

    if (query.search) {
      const pattern = `%${escapeLike(query.search)}%`;
      qb.andWhere(
        `(c.title ILIKE :pattern ESCAPE '\\' OR u.email ILIKE :pattern ESCAPE '\\' OR u.name ILIKE :pattern ESCAPE '\\')`,
        { pattern },
      );
    }

    qb.orderBy('c.updatedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [conversations, total] = await qb.getManyAndCount();
    const ids = conversations.map((c) => c.id);

    const messageStats = new Map<string, { count: number; lastAt: Date | null }>();
    if (ids.length > 0) {
      const rows = await this.aiMessageRepo
        .createQueryBuilder('m')
        .select('m.conversationId', 'conversationId')
        .addSelect('COUNT(*)::int', 'count')
        .addSelect('MAX(m.createdAt)', 'lastAt')
        .where({ conversationId: In(ids) })
        .groupBy('m.conversationId')
        .getRawMany<{ conversationId: string; count: number; lastAt: Date | null }>();

      for (const r of rows) {
        messageStats.set(r.conversationId, {
          count: Number(r.count),
          lastAt: r.lastAt,
        });
      }
    }

    return {
      items: conversations.map((c) => {
        const stats = messageStats.get(c.id);
        return {
          id: c.id,
          title: c.title,
          user: c.user
            ? { id: c.user.id, name: c.user.name, email: c.user.email }
            : null,
          messageCount: stats?.count ?? 0,
          lastMessageAt: stats?.lastAt ?? c.updatedAt,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        };
      }),
      meta: buildMeta(total, page, limit),
    };
  }

  async getAiConversationById(conversationId: string) {
    const conversation = await this.aiConversationRepo.findOne({
      where: { id: conversationId },
      relations: { user: true },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        user: { id: true, name: true, email: true },
      },
    });
    if (!conversation) {
      throw new NotFoundException('AI conversation not found');
    }

    const messages = await this.aiMessageRepo.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
    });

    return { conversation, messages };
  }
}
