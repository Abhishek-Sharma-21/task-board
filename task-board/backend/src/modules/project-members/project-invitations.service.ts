import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EmailService } from '../../email/email.service.js';
import { NotificationCategory } from '../notifications/notification.constants.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ProjectAccessService } from '../projects/project-access.service.js';
import { ProjectMember, ProjectRole } from '../projects/entities/project-member.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { ProjectInvitation } from './entities/project-invitation.entity.js';
import { InvitationStatus } from '../organizations/entities/organization-invitation.entity.js';
import { SendProjectInvitationDto } from './dtos/send-project-invitation.dto.js';

const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class ProjectInvitationsService {
  private readonly logger = new Logger(ProjectInvitationsService.name);

  constructor(
    @InjectRepository(ProjectInvitation)
    private readonly invitationRepo: Repository<ProjectInvitation>,
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo: Repository<ProjectMember>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly projectAccessService: ProjectAccessService,
    private readonly emailService: EmailService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  private async assertCanManagePersonalProject(
    projectId: string,
    userId: string,
  ) {
    const context = await this.projectAccessService.assertCanManageBoardsOrMembers(
      projectId,
      userId,
      'Only the personal project owner or a project admin can manage invitations',
    );
    if (!context.isPersonal) {
      throw new BadRequestException(
        'Project invitations are only available for personal projects',
      );
    }
    return context;
  }

  private hashToken(token: string): Buffer {
    return createHash('sha256').update(token).digest();
  }

  private verifyToken(token: string, tokenHash: string | null): boolean {
    if (!tokenHash) return false;
    const expected = Buffer.from(tokenHash, 'hex');
    const actual = this.hashToken(token);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  private formatInvitation(invitation: ProjectInvitation) {
    return {
      id: invitation.id,
      email: invitation.invitedEmail,
      status: invitation.status,
      permissions: {
        canRead: invitation.canRead,
        canCreate: invitation.canCreate,
        canEdit: invitation.canEdit,
        canDelete: invitation.canDelete,
      },
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
      respondedAt: invitation.respondedAt,
      invitedBy: invitation.invitedBy
        ? {
            id: invitation.invitedBy.id,
            name: invitation.invitedBy.name,
          }
        : null,
      project: invitation.project
        ? {
            id: invitation.project.id,
            name: invitation.project.name,
            organizationId: invitation.project.organizationId,
          }
        : undefined,
    };
  }

  async sendInvitation(projectId: string, userId: string, dto: SendProjectInvitationDto) {
    const context = await this.assertCanManagePersonalProject(projectId, userId);
    const email = dto.email.trim().toLowerCase();
    const permissions = dto.permissions;

    if (!permissions.canRead) {
      throw new BadRequestException(
        'Project collaborators must have read access',
      );
    }

    const invitedUser = await this.userRepo.findOne({ where: { email } });
    if (invitedUser) {
      const existingMember = await this.projectMemberRepo.findOne({
        where: { projectId, userId: invitedUser.id },
      });
      if (existingMember) {
        throw new ConflictException('User is already a member of this project');
      }
    }

    const existingInvitation = await this.invitationRepo.findOne({
      where: { projectId, invitedEmail: email, status: InvitationStatus.PENDING },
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

    const token = randomBytes(32).toString('hex');
    const inviter = await this.userRepo.findOne({ where: { id: userId } });
    if (!inviter) {
      throw new NotFoundException('Inviting user not found');
    }

    const invitation = this.invitationRepo.create({
      projectId,
      invitedEmail: email,
      invitedUserId: invitedUser?.id ?? null,
      invitedById: userId,
      role: ProjectRole.MEMBER,
      ...permissions,
      tokenHash: this.hashToken(token).toString('hex'),
      status: InvitationStatus.PENDING,
      expiresAt: new Date(Date.now() + INVITATION_LIFETIME_MS),
      respondedAt: null,
    });
    const savedInvitation = await this.invitationRepo.save(invitation);
    const actionUrl = `/project-invitations?invitationId=${encodeURIComponent(savedInvitation.id)}&token=${encodeURIComponent(token)}&action=accept`;

    const shouldSendEmail =
      !invitedUser ||
      !this.notificationsService ||
      (await this.notificationsService.shouldSendEmailNotification(
        invitedUser.id,
        context.project.organizationId,
        NotificationCategory.PROJECT_INVITATION,
      ));

    let emailSent = false;
    if (shouldSendEmail) {
      try {
        await this.emailService.sendProjectInvitationEmail(
          email,
          context.project.name,
          inviter.name || inviter.email,
          savedInvitation.id,
          token,
          savedInvitation.expiresAt,
        );
        emailSent = true;
      } catch (error) {
        this.logger.warn(
          `Project invitation email delivery failed for invitation ${savedInvitation.id}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        );
      }
    }

    if (invitedUser && this.notificationsService) {
      await this.notificationsService.emitToUsers({
        actorId: userId,
        recipientIds: [invitedUser.id],
        organizationId: context.project.organizationId,
        projectId,
        type: NotificationCategory.PROJECT_INVITATION,
        title: `Invitation to ${context.project.name}`,
        message: `${inviter.name || inviter.email} invited you to a personal project.`,
        actionUrl,
        skipEmail: true,
      });
    }

    return {
      message: emailSent
        ? 'Project invitation created and email sent'
        : 'Project invitation created, but no email was sent',
      emailSent,
      invitation: this.formatInvitation(savedInvitation),
    };
  }

  async getSentInvitations(projectId: string, userId: string) {
    await this.assertCanManagePersonalProject(projectId, userId);
    const invitations = await this.invitationRepo.find({
      where: { projectId },
      relations: { invitedBy: true },
      order: { createdAt: 'DESC' },
    });

    const now = new Date();
    const expired = invitations.filter(
      (invitation) =>
        invitation.status === InvitationStatus.PENDING &&
        invitation.expiresAt <= now,
    );
    if (expired.length > 0) {
      for (const invitation of expired) {
        invitation.status = InvitationStatus.EXPIRED;
      }
      await this.invitationRepo.save(expired);
    }

    return {
      total: invitations.length,
      invitations: invitations.map((invitation) =>
        this.formatInvitation(invitation),
      ),
    };
  }

  async getReceivedInvitations(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const invitations = await this.invitationRepo.find({
      where: {
        invitedEmail: user.email.trim().toLowerCase(),
        status: InvitationStatus.PENDING,
      },
      relations: {
        project: true,
        invitedBy: true,
      },
      order: { createdAt: 'DESC' },
    });

    const now = new Date();
    const expired = invitations.filter((invitation) => invitation.expiresAt <= now);
    if (expired.length > 0) {
      for (const invitation of expired) {
        invitation.status = InvitationStatus.EXPIRED;
      }
      await this.invitationRepo.save(expired);
    }

    return {
      invitations: invitations
        .filter((invitation) => invitation.expiresAt > now)
        .map((invitation) => this.formatInvitation(invitation)),
    };
  }

  async getSentInvitationsByUser(userId: string) {
    const invitations = await this.invitationRepo.find({
      where: { invitedById: userId },
      relations: {
        project: true,
        invitedBy: true,
      },
      order: { createdAt: 'DESC' },
    });

    const now = new Date();
    const expired = invitations.filter(
      (invitation) =>
        invitation.status === InvitationStatus.PENDING &&
        invitation.expiresAt <= now,
    );
    if (expired.length > 0) {
      for (const invitation of expired) {
        invitation.status = InvitationStatus.EXPIRED;
      }
      await this.invitationRepo.save(expired);
    }

    return {
      total: invitations.length,
      invitations: invitations.map((invitation) =>
        this.formatInvitation(invitation),
      ),
    };
  }

  async cancelInvitation(projectId: string, invitationId: string, userId: string) {
    await this.assertCanManagePersonalProject(projectId, userId);
    const invitation = await this.invitationRepo.findOne({
      where: { id: invitationId, projectId },
    });
    if (!invitation) throw new NotFoundException('Invitation not found');
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('Only pending invitations can be cancelled');
    }

    invitation.status = InvitationStatus.CANCELLED;
    await this.invitationRepo.save(invitation);
    return { message: 'Project invitation cancelled' };
  }

  async respondToInvitation(
    invitationId: string,
    userId: string,
    token: string | undefined,
    accept: boolean,
  ) {
    const invitation = await this.invitationRepo.findOne({
      where: { id: invitationId },
      relations: { project: { organization: true } },
    });
    if (!invitation) throw new NotFoundException('Invitation not found');
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('This invitation is no longer pending');
    }
    if (token !== undefined && !this.verifyToken(token, invitation.tokenHash)) {
      throw new ForbiddenException('Invalid project invitation token');
    }
    if (invitation.expiresAt <= new Date()) {
      invitation.status = InvitationStatus.EXPIRED;
      await this.invitationRepo.save(invitation);
      throw new BadRequestException('Project invitation has expired');
    }

    const [user, context] = await Promise.all([
      this.userRepo.findOne({ where: { id: userId } }),
      this.projectAccessService.resolveContext(invitation.projectId, userId),
    ]);
    if (!user) throw new NotFoundException('User not found');
    if (!user.isEmailVerified) {
      throw new ForbiddenException('Please verify your email first');
    }
    if (user.email.trim().toLowerCase() !== invitation.invitedEmail) {
      throw new ForbiddenException(
        'This invitation was sent to a different email address',
      );
    }
    if (!context.isPersonal) {
      throw new BadRequestException(
        'Project invitations are only available for personal projects',
      );
    }

    if (accept) {
      const existingMember = await this.projectMemberRepo.findOne({
        where: { projectId: invitation.projectId, userId },
      });
      if (existingMember) {
        throw new ConflictException('You are already a member of this project');
      }

      const member = this.projectMemberRepo.create({
        projectId: invitation.projectId,
        userId,
        role: invitation.role,
        canRead: invitation.canRead,
        canCreate: invitation.canCreate,
        canEdit: invitation.canEdit,
        canDelete: invitation.canDelete,
      });
      await this.projectMemberRepo.save(member);
      invitation.status = InvitationStatus.ACCEPTED;
      invitation.invitedUserId = userId;
      invitation.respondedAt = new Date();
      await this.invitationRepo.save(invitation);

      if (this.notificationsService) {
        await this.notificationsService.emitToUsers({
          actorId: userId,
          recipientIds: [invitation.invitedById],
          organizationId: invitation.project.organizationId,
          projectId: invitation.projectId,
          type: NotificationCategory.MEMBER_JOINED_PROJECT,
          title: `Member joined ${invitation.project.name}`,
          message: `${user.name || user.email} accepted your project invitation.`,
          actionUrl: `/personal/projects/${invitation.projectId}?tab=members`,
        });
      }

      return {
        message: 'Project invitation accepted',
        projectId: invitation.projectId,
      };
    }

    invitation.status = InvitationStatus.REJECTED;
    invitation.invitedUserId = userId;
    invitation.respondedAt = new Date();
    await this.invitationRepo.save(invitation);
    return { message: 'Project invitation declined' };
  }
}
