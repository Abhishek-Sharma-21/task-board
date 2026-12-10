import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsOrder, FindOptionsWhere, ILike, Repository } from 'typeorm';

import { CreateOrganizationDto } from './dto/create-organization.dto.js';
import { Organization, WorkspaceType } from './entities/organization.entity.js';
import {
  OrganizationMember,
  OrganizationRole,
} from './entities/organization-member.entity.js';
import { GetOrganizationsQueryDto } from './dto/organization-query.dto.js';
import { UpdateOrganizationDto } from './dto/update-organization.dto.js';
import { GetOrganizationMembersQueryDto } from './dto/get-organization-member.dto.js';
import { UserEntity } from '../user/entities/user.entity.js';
// import { AddOrganizationMemberDto } from './dto/add-organization-member.dto.js';
import { UpdateOrganizationMemberRoleDto } from './dto/update-organization-member.dto.js';
import { TransferOrganizationOwnershipDto } from './dto/transfer-organization-ownership.dto.js';
import {
  InvitationStatus,
  OrganizationInvitation,
} from './entities/organization-invitation.entity.js';
import { SendOrganizationInvitationDto } from './dto/send-organization-invitation.dto.js';
import { EmailService } from '../../email/email.service.js';
import { NotificationCategory } from '../notifications/notification.constants.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { In } from 'typeorm';

@Injectable()
export class OrganizationsService {
  constructor(
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,

    @InjectRepository(OrganizationMember)
    private readonly memberRepo: Repository<OrganizationMember>,

    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(OrganizationInvitation)
    private readonly invitationRepo: Repository<OrganizationInvitation>,

    private readonly emailService: EmailService,

    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  private assertOrganizationWorkspace(organization: Organization): void {
    if (organization.workspaceType === WorkspaceType.PERSONAL) {
      throw new BadRequestException(
        'This action is only available for Organization workspaces',
      );
    }
  }

  public async ensurePersonalWorkspace(userId: string): Promise<Organization> {
    const existing = await this.orgRepo.findOne({
      where: { ownerId: userId, workspaceType: WorkspaceType.PERSONAL },
    });
    if (existing) {
      const existingMember = await this.memberRepo.findOne({
        where: { organizationId: existing.id, userId },
      });
      if (!existingMember) {
        await this.memberRepo.save(
          this.memberRepo.create({
            userId,
            organizationId: existing.id,
            role: OrganizationRole.OWNER,
          }),
        );
      }
      return existing;
    }

    try {
      const personal = await this.orgRepo.save(
        this.orgRepo.create({
          name: 'My Space',
          description: 'Personal workspace',
          workspaceType: WorkspaceType.PERSONAL,
          ownerId: userId,
        }),
      );
      await this.memberRepo.save(
        this.memberRepo.create({
          userId,
          organizationId: personal.id,
          role: OrganizationRole.OWNER,
        }),
      );
      return personal;
    } catch {
      const fallback = await this.orgRepo.findOne({
        where: { ownerId: userId, workspaceType: WorkspaceType.PERSONAL },
      });
      if (!fallback) {
        throw new BadRequestException('Unable to initialize personal workspace');
      }
      return fallback;
    }
  }

  public async getWorkspaces(userId: string) {
    const allMemberships = await this.memberRepo.find({
      where: { userId },
      relations: { organization: true },
      order: { joinedAt: 'DESC' },
    });

    const personalMembership = allMemberships.find(
      (m) => m.organization?.workspaceType === WorkspaceType.PERSONAL,
    );
    const personal = personalMembership
      ? personalMembership.organization
      : await this.ensurePersonalWorkspace(userId);

    const orgMemberships = allMemberships.filter(
      (m) => m.organization?.workspaceType === WorkspaceType.ORGANIZATION,
    );

    return {
      personal: {
        id: personal.id,
        name: personal.name,
        description: personal.description,
        workspaceType: personal.workspaceType,
        ownerId: personal.ownerId,
        createdAt: personal.createdAt,
        updatedAt: personal.updatedAt,
      },
      organizations: orgMemberships.map((m) => ({
        id: m.id,
        role: m.role,
        joinedAt: m.joinedAt,
        organization: {
          id: m.organization.id,
          name: m.organization.name,
          description: m.organization.description,
          workspaceType: m.organization.workspaceType,
          ownerId: m.organization.ownerId,
          createdAt: m.organization.createdAt,
          updatedAt: m.organization.updatedAt,
        },
      })),
    };
  }

  public async createOrganization(dto: CreateOrganizationDto, userId: string) {
    const organization = this.orgRepo.create({
      name: dto.name,
      description: dto.description ?? null,
      workspaceType: WorkspaceType.ORGANIZATION,
      ownerId: userId,
    });

    const savedOrganization = await this.orgRepo.save(organization);

    const member = this.memberRepo.create({
      userId,
      organizationId: savedOrganization.id,
      role: OrganizationRole.OWNER,
    });

    await this.memberRepo.save(member);

    return savedOrganization;
  }

  public async getUserOrganizations(
    userId: string,
    query: GetOrganizationsQueryDto,
  ) {
    const {
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'DESC',
      search,
      workspaceType,
    } = query;

    // 1. Calculate records to skip
    const skip = (page - 1) * limit;

    // 2. Prepare filter
    const where: FindOptionsWhere<OrganizationMember> = {
      userId,
      organization: {
        workspaceType: workspaceType ?? WorkspaceType.ORGANIZATION,
        ...(search ? { name: ILike(`%${search}%`) } : {}),
      },
    };

    // 3. Prepare sorting
    const order: FindOptionsOrder<OrganizationMember> =
      sortBy === 'name'
        ? { organization: { name: sortOrder } }
        : sortBy === 'updatedAt'
          ? { organization: { updatedAt: sortOrder } }
          : { organization: { createdAt: sortOrder } };

    // 4. Fetch organizations with total count
    const [organizations, total] = await this.memberRepo.findAndCount({
      where,
      relations: {
        organization: true,
      },
      select: {
        id: true,
        role: true,
        joinedAt: true,
        organization: {
          id: true,
          name: true,
          description: true,
          workspaceType: true,
          ownerId: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      order,
      skip,
      take: limit,
    });

    // 5. Return paginated response
    return {
      data: organizations,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    };
  }

  public async updateOrganization(
    organizationId: string,
    userId: string,
    dto: UpdateOrganizationDto,
  ) {
    const organization = await this.orgRepo.findOne({
      where: {
        id: organizationId,
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    if (organization.ownerId !== userId) {
      throw new ForbiddenException(
        'Only organization owner can update this organization',
      );
    }

    Object.assign(organization, dto);

    return this.orgRepo.save(organization);
  }

  public async deleteOrganization(organizationId: string, userId: string) {
    const organization = await this.orgRepo.findOne({
      where: {
        id: organizationId,
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    if (organization.workspaceType === WorkspaceType.PERSONAL) {
      throw new ForbiddenException('Personal workspace cannot be deleted');
    }

    if (organization.ownerId !== userId) {
      throw new ForbiddenException(
        'Only organization owner can delete this organization',
      );
    }

    await this.orgRepo.remove(organization);

    return {
      message: 'Organization deleted successfully',
    };
  }

  public async getOrganizationDetails(organizationId: string, userId: string) {
    const membership = await this.memberRepo.findOne({
      where: {
        organizationId,
        userId,
      },
      relations: {
        organization: true,
      },
      select: {
        id: true,
        role: true,
        organization: {
          id: true,
          name: true,
          description: true,
          workspaceType: true,
          ownerId: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    });

    if (!membership) {
      throw new NotFoundException(
        'Organization not found or you are not a member',
      );
    }

    return {
      id: membership.organization.id,
      name: membership.organization.name,
      description: membership.organization.description,
      workspaceType: membership.organization.workspaceType,
      ownerId: membership.organization.ownerId,
      role: membership.role,
      createdAt: membership.organization.createdAt,
      updatedAt: membership.organization.updatedAt,
    };
  }

  public async getOrganizationMembers(
    organizationId: string,
    userId: string,
    query: GetOrganizationMembersQueryDto,
  ) {
    const { page = 1, limit = 10, sortOrder = 'ASC', role, search } = query;

    // Check whether requesting user belongs to this organization
    const currentMembership = await this.memberRepo.findOne({
      where: {
        organizationId,
        userId,
      },
    });

    if (!currentMembership) {
      throw new NotFoundException(
        'Organization not found or you are not a member',
      );
    }

    const where: FindOptionsWhere<OrganizationMember> = {
      organizationId,
    };

    if (role) {
      where.role = role;
    }

    if (search) {
      where.user = [
        { name: ILike(`%${search}%`) },
        { email: ILike(`%${search}%`) },
      ];
    }

    const order: FindOptionsOrder<OrganizationMember> = {
      joinedAt: sortOrder,
    };

    const [members, total] = await this.memberRepo.findAndCount({
      where,
      relations: {
        user: true,
      },
      select: {
        id: true,
        userId: true,
        role: true,
        joinedAt: true,
        user: {
          id: true,
          name: true,
          email: true,
        },
      },
      order,
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data: members.map((member) => ({
        id: member.id,
        userId: member.userId,
        name: member.user.name,
        email: member.user.email,
        role: member.role,
        joinedAt: member.joinedAt,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    };
  }

  // public async addOrganizationMember(
  //   organizationId: string,
  //   userId: string,
  //   dto: AddOrganizationMemberDto,
  // ) {
  //   // Check organization exists
  //   const organization = await this.orgRepo.findOne({
  //     where: {
  //       id: organizationId,
  //     },
  //   });

  //   if (!organization) {
  //     throw new NotFoundException('Organization not found');
  //   }

  //   // Check current user's role
  //   const currentMembership = await this.memberRepo.findOne({
  //     where: {
  //       organizationId,
  //       userId,
  //     },
  //   });

  //   if (
  //     !currentMembership ||
  //     ![OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(
  //       currentMembership.role,
  //     )
  //   ) {
  //     throw new ForbiddenException(
  //       'Only organization owner or admin can add members',
  //     );
  //   }

  //   // Find user by email
  //   const user = await this.userRepo.findOne({
  //     where: {
  //       email: dto.email,
  //     },
  //   });

  //   if (!user) {
  //     throw new NotFoundException('User not found');
  //   }

  //   // Check existing membership
  //   const existingMember = await this.memberRepo.findOne({
  //     where: {
  //       organizationId,
  //       userId: user.id,
  //     },
  //   });

  //   if (existingMember) {
  //     throw new ConflictException(
  //       'User is already a member of this organization',
  //     );
  //   }

  //   // Create membership
  //   const newMember = this.memberRepo.create({
  //     organizationId,
  //     userId: user.id,
  //     role: OrganizationRole.MEMBER,
  //   });

  //   const savedMember = await this.memberRepo.save(newMember);

  //   return {
  //     message: 'Member added successfully',
  //     data: {
  //       id: savedMember.id,
  //       userId: user.id,
  //       name: user.name,
  //       email: user.email,
  //       role: savedMember.role,
  //       joinedAt: savedMember.joinedAt,
  //     },
  //   };
  // }

  public async updateOrganizationMemberRole(
    organizationId: string,
    memberId: string,
    userId: string,
    dto: UpdateOrganizationMemberRoleDto,
  ) {
    // Check organization exists
    const organization = await this.orgRepo.findOne({
      where: {
        id: organizationId,
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    this.assertOrganizationWorkspace(organization);

    // Only owner can update member roles
    if (organization.ownerId !== userId) {
      throw new ForbiddenException(
        'Only organization owner can update member roles',
      );
    }

    // Find target member
    const member = await this.memberRepo.findOne({
      where: {
        id: memberId,
        organizationId,
      },
    });

    if (!member) {
      throw new NotFoundException('Organization member not found');
    }

    // Prevent changing owner's role
    if (member.role === OrganizationRole.OWNER) {
      throw new ForbiddenException('Organization owner role cannot be changed');
    }

    member.role = dto.role;

    const updatedMember = await this.memberRepo.save(member);

    return {
      message: 'Member role updated successfully',
      data: {
        id: updatedMember.id,
        userId: updatedMember.userId,
        role: updatedMember.role,
      },
    };
  }

  public async removeOrganizationMember(
    organizationId: string,
    memberId: string,
    userId: string,
  ) {
    // Check organization exists
    const organization = await this.orgRepo.findOne({
      where: {
        id: organizationId,
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    this.assertOrganizationWorkspace(organization);

    // Check current user's membership
    const currentMembership = await this.memberRepo.findOne({
      where: {
        organizationId,
        userId,
      },
    });

    if (
      !currentMembership ||
      ![OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(
        currentMembership.role,
      )
    ) {
      throw new ForbiddenException(
        'Only organization owner or admin can remove members',
      );
    }

    // Find target member
    const member = await this.memberRepo.findOne({
      where: {
        id: memberId,
        organizationId,
      },
    });

    if (!member) {
      throw new NotFoundException('Organization member not found');
    }

    // Prevent removing owner
    if (member.role === OrganizationRole.OWNER) {
      throw new ForbiddenException('Organization owner cannot be removed');
    }

    // Admin cannot remove another admin
    if (
      currentMembership.role === OrganizationRole.ADMIN &&
      member.role === OrganizationRole.ADMIN
    ) {
      throw new ForbiddenException('Admin cannot remove another admin');
    }

    await this.memberRepo.remove(member);

    return {
      message: 'Organization member removed successfully',
    };
  }

  public async leaveOrganization(organizationId: string, userId: string) {
    // Check organization exists
    const organization = await this.orgRepo.findOne({
      where: {
        id: organizationId,
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    this.assertOrganizationWorkspace(organization);

    // Find current user's membership
    const membership = await this.memberRepo.findOne({
      where: {
        organizationId,
        userId,
      },
    });

    if (!membership) {
      throw new NotFoundException('You are not a member of this organization');
    }

    // Owner cannot leave directly
    if (membership.role === OrganizationRole.OWNER) {
      throw new ForbiddenException(
        'Owner must transfer ownership before leaving the organization',
      );
    }

    await this.memberRepo.remove(membership);

    return {
      message: 'You have left the organization successfully',
    };
  }

  public async transferOrganizationOwnership(
    organizationId: string,
    userId: string,
    dto: TransferOrganizationOwnershipDto,
  ) {
    // Check organization exists
    const organization = await this.orgRepo.findOne({
      where: {
        id: organizationId,
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    this.assertOrganizationWorkspace(organization);

    // Only current owner can transfer ownership
    if (organization.ownerId !== userId) {
      throw new ForbiddenException(
        'Only organization owner can transfer ownership',
      );
    }

    // Find current owner's membership
    const currentOwner = await this.memberRepo.findOne({
      where: {
        organizationId,
        userId,
        role: OrganizationRole.OWNER,
      },
    });

    if (!currentOwner) {
      throw new NotFoundException('Current owner membership not found');
    }

    // Find target member
    const newOwner = await this.memberRepo.findOne({
      where: {
        id: dto.memberId,
        organizationId,
      },
    });

    if (!newOwner) {
      throw new NotFoundException(
        'Target member not found in this organization',
      );
    }

    if (newOwner.userId === userId) {
      throw new ConflictException('You are already the organization owner');
    }

    // Update roles
    currentOwner.role = OrganizationRole.ADMIN;
    newOwner.role = OrganizationRole.OWNER;

    await this.memberRepo.save([currentOwner, newOwner]);

    // Update organization owner
    organization.ownerId = newOwner.userId;
    await this.orgRepo.save(organization);

    return {
      message: 'Organization ownership transferred successfully',
      data: {
        previousOwnerId: userId,
        newOwnerId: newOwner.userId,
      },
    };
  }

  public async sendInvitation(
    organizationId: string,
    userId: string,
    dto: SendOrganizationInvitationDto,
  ) {
    // 1. Check organization
    const organization = await this.orgRepo.findOne({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    this.assertOrganizationWorkspace(organization);

    // 2. Check sender permission
    const sender = await this.memberRepo.findOne({
      where: { organizationId, userId },
    });

    if (
      !sender ||
      ![OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(sender.role)
    ) {
      throw new ForbiddenException('You are not allowed to invite members');
    }

    // 3. Normalize email
    const email = dto.email.trim().toLowerCase();

    // 4. Find registered user
    const invitedUser = await this.userRepo.findOne({
      where: { email },
    });

    // 5. Check existing membership
    if (invitedUser) {
      const existingMember = await this.memberRepo.findOne({
        where: {
          organizationId,
          userId: invitedUser.id,
        },
      });

      if (existingMember) {
        throw new ConflictException(
          'User is already a member of this organization',
        );
      }
    }

    // 6. Check existing pending invitation
    const existingInvitation = await this.invitationRepo.findOne({
      where: {
        organizationId,
        invitedEmail: email,
        status: InvitationStatus.PENDING,
      },
    });

    if (existingInvitation) {
      if (existingInvitation.expiresAt > new Date()) {
        throw new ConflictException(
          'An invitation is already pending for this email',
        );
      }

      existingInvitation.status = InvitationStatus.EXPIRED;
      await this.invitationRepo.save(existingInvitation);
    }

    // 7. Create invitation
    const invitation = this.invitationRepo.create({
      organizationId,
      invitedEmail: email,
      invitedUserId: invitedUser?.id ?? null,
      invitedById: userId,
      status: InvitationStatus.PENDING,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const savedInvitation = await this.invitationRepo.save(invitation);

    if (invitedUser && this.notificationsService) {
      await this.notificationsService.emitToUsers({
        actorId: userId,
        recipientIds: [invitedUser.id],
        organizationId,
        type: NotificationCategory.PROJECT_INVITATION,
        title: `Invitation to ${organization.name}`,
        message: `You were invited to join "${organization.name}".`,
        actionUrl: `/invitations?invitationId=${savedInvitation.id}`,
      });
    }

    // 8. Send invitation email
    let emailSent = false;

    try {
      await this.emailService.sendInvitationEmail(
        email,
        organization.name,
        savedInvitation.id,
        savedInvitation.expiresAt,
      );

      emailSent = true;
    } catch (error) {
      console.error('Invitation email failed:', error);
    }

    // 9. Return response
    return {
      message: emailSent
        ? 'Invitation created and email sent successfully'
        : 'Invitation created, but email could not be sent',
      emailSent,
      invitation: {
        id: savedInvitation.id,
        email: savedInvitation.invitedEmail,
        status: savedInvitation.status,
        expiresAt: savedInvitation.expiresAt,
      },
    };
  }

  async getReceivedInvitations(userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const invitations = await this.invitationRepo.find({
      where: {
        invitedEmail: user.email,
        status: InvitationStatus.PENDING,
      },
      relations: {
        organization: true,
        invitedBy: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    const now = new Date();

    const activeInvitations = invitations.filter(
      (invitation) => invitation.expiresAt > now,
    );

    const expiredInvitations = invitations.filter(
      (invitation) => invitation.expiresAt <= now,
    );

    // Update expired invitations in database
    if (expiredInvitations.length > 0) {
      await this.invitationRepo.update(
        {
          id: In(expiredInvitations.map((invitation) => invitation.id)),
        },
        {
          status: InvitationStatus.EXPIRED,
        },
      );
    }

    return {
      total: activeInvitations.length,
      invitations: activeInvitations.map((invitation) => ({
        id: invitation.id,
        email: invitation.invitedEmail,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
        organization: {
          id: invitation.organization.id,
          name: invitation.organization.name,
        },
        invitedBy: {
          id: invitation.invitedBy.id,
        },
      })),
    };
  }

  async acceptInvitation(invitationId: string, userId: string) {
    // 1. Find invitation
    const invitation = await this.invitationRepo.findOne({
      where: { id: invitationId },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    // 2. Check invitation status
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('This invitation is no longer pending');
    }

    // 3. Check expiry
    if (invitation.expiresAt <= new Date()) {
      invitation.status = InvitationStatus.EXPIRED;
      await this.invitationRepo.save(invitation);

      throw new BadRequestException('Invitation has expired');
    }

    // 4. Find logged-in user
    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // 5. Verify email
    if (!user.isEmailVerified) {
      throw new ForbiddenException('Please verify your email first');
    }

    if (user.email.toLowerCase() !== invitation.invitedEmail.toLowerCase()) {
      throw new ForbiddenException(
        'This invitation was sent to a different email address',
      );
    }

    // 6. Check existing membership
    const existingMember = await this.memberRepo.findOne({
      where: {
        userId,
        organizationId: invitation.organizationId,
      },
    });

    if (existingMember) {
      throw new ConflictException(
        'You are already a member of this organization',
      );
    }

    // 7. Create organization membership
    const member = this.memberRepo.create({
      userId,
      organizationId: invitation.organizationId,
      role: OrganizationRole.MEMBER,
    });

    await this.memberRepo.save(member);

    // 8. Update invitation
    invitation.status = InvitationStatus.ACCEPTED;
    invitation.invitedUserId = userId;
    invitation.respondedAt = new Date();

    await this.invitationRepo.save(invitation);

    if (this.notificationsService) {
      const [org, orgAdmins] = await Promise.all([
        this.orgRepo.findOne({ where: { id: invitation.organizationId } }),
        this.memberRepo.find({
          where: {
            organizationId: invitation.organizationId,
            role: In([OrganizationRole.OWNER, OrganizationRole.ADMIN]),
          },
        }),
      ]);
      await this.notificationsService.emitToUsers({
        actorId: userId,
        recipientIds: orgAdmins.map((m) => m.userId),
        organizationId: invitation.organizationId,
        type: NotificationCategory.MEMBER_JOINED_PROJECT,
        title: `Member joined ${org?.name ?? 'organization'}`,
        message: `${user.name || user.email} accepted the invitation to join ${org?.name ?? 'the organization'}.`,
        actionUrl: `/organizations/${invitation.organizationId}`,
      });
    }

    return {
      message: 'Invitation accepted successfully',
      organizationId: invitation.organizationId,
      memberId: member.id,
      role: member.role,
    };
  }

  async rejectInvitation(invitationId: string, userId: string) {
    // 1. Find invitation
    const invitation = await this.invitationRepo.findOne({
      where: { id: invitationId },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    // 2. Check status
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('This invitation is no longer pending');
    }

    // 3. Check expiry
    if (invitation.expiresAt <= new Date()) {
      invitation.status = InvitationStatus.EXPIRED;
      await this.invitationRepo.save(invitation);

      throw new BadRequestException('Invitation has expired');
    }

    // 4. Find logged-in user
    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // 5. Verify email
    if (!user.isEmailVerified) {
      throw new ForbiddenException('Please verify your email first');
    }

    if (user.email.toLowerCase() !== invitation.invitedEmail.toLowerCase()) {
      throw new ForbiddenException(
        'This invitation was sent to a different email address',
      );
    }

    // 6. Reject invitation
    invitation.status = InvitationStatus.REJECTED;
    invitation.invitedUserId = userId;
    invitation.respondedAt = new Date();

    await this.invitationRepo.save(invitation);

    return {
      message: 'Invitation rejected successfully',
    };
  }

  async getSentInvitations(organizationId: string, userId: string) {
    // 1. Check organization
    const organization = await this.orgRepo.findOne({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    this.assertOrganizationWorkspace(organization);

    // 2. Check permission
    const sender = await this.memberRepo.findOne({
      where: { organizationId, userId },
    });

    if (
      !sender ||
      ![OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(sender.role)
    ) {
      throw new ForbiddenException(
        'You are not allowed to view sent invitations',
      );
    }

    // 3. Get invitations
    const invitations = await this.invitationRepo.find({
      where: { organizationId },
      relations: {
        invitedBy: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    // 4. Update expired pending invitations
    const now = new Date();

    const expiredInvitations = invitations.filter(
      (invitation) =>
        invitation.status === InvitationStatus.PENDING &&
        invitation.expiresAt <= now,
    );

    if (expiredInvitations.length > 0) {
      for (const invitation of expiredInvitations) {
        invitation.status = InvitationStatus.EXPIRED;
      }

      await this.invitationRepo.save(expiredInvitations);
    }

    // 5. Return response
    return {
      total: invitations.length,
      invitations: invitations.map((invitation) => ({
        id: invitation.id,
        email: invitation.invitedEmail,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
        respondedAt: invitation.respondedAt,
        invitedBy: {
          id: invitation.invitedBy.id,
          name: invitation.invitedBy.name,
        },
      })),
    };
  }

  async cancelInvitation(
    organizationId: string,
    invitationId: string,
    userId: string,
  ) {
    // 1. Check organization
    const organization = await this.orgRepo.findOne({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    this.assertOrganizationWorkspace(organization);

    // 2. Check permission
    const sender = await this.memberRepo.findOne({
      where: { organizationId, userId },
    });

    if (
      !sender ||
      ![OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(sender.role)
    ) {
      throw new ForbiddenException('You are not allowed to cancel invitations');
    }

    // 3. Find invitation
    const invitation = await this.invitationRepo.findOne({
      where: {
        id: invitationId,
        organizationId,
      },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    // 4. Check status
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        'Only pending invitations can be cancelled',
      );
    }

    // 5. Cancel invitation
    invitation.status = InvitationStatus.CANCELLED;
    await this.invitationRepo.save(invitation);

    return {
      message: 'Invitation cancelled successfully',
    };
  }
}
