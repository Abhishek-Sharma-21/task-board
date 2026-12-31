import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  NotificationsService,
} from '../notifications/notifications.service.js';
import { AblyService } from '../notifications/ably.service.js';
import {
  buildProjectChatActionUrl,
  extractMentionedUserIds,
} from '../notifications/mentions.util.js';
import { NotificationCategory } from '../notifications/notification.constants.js';
import {
  ProjectFilesService,
  type FormattedProjectFile,
} from '../project-files/project-files.service.js';
import { ProjectAccessService } from '../projects/project-access.service.js';
import { ProjectMessage } from './entities/project-message.entity.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';

export interface FormattedProjectMessage {
  id: string;
  projectId: string;
  body: string;
  createdAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  sender: {
    id: string;
    name: string;
    email: string;
  };
  attachments: FormattedProjectFile[];
}

export interface DeleteProjectMessageResult {
  id: string;
  projectId: string;
  hardDeleted: boolean;
  deletedAt: Date | null;
  message: FormattedProjectMessage | null;
}

/** Edit window, and the window inside which delete removes the message entirely. */
const MESSAGE_ACTION_WINDOW_MS = 2 * 60 * 1000;

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ProjectMessage)
    private readonly messageRepo: Repository<ProjectMessage>,
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo: Repository<ProjectMember>,
    @InjectRepository(OrganizationMember)
    private readonly organizationMemberRepo: Repository<OrganizationMember>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly projectAccessService: ProjectAccessService,
    private readonly ablyService: AblyService,
    private readonly notificationsService: NotificationsService,
    private readonly projectFilesService: ProjectFilesService,
  ) {}

  async listMessages(
    projectId: string,
    userId: string,
    page = 1,
    limit = 50,
  ) {
    await this.projectAccessService.assertCanReadProject(projectId, userId);

    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);

    const [rows, total] = await this.messageRepo.findAndCount({
      where: { projectId },
      relations: { sender: true, attachments: { uploadedBy: true } },
      order: { createdAt: 'DESC' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });

    return {
      data: rows.reverse().map((row) => this.formatMessage(row)),
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  async sendMessage(
    projectId: string,
    userId: string,
    body: string,
    fileIds?: string[],
  ) {
    const access = await this.projectAccessService.assertCanWriteTasks(
      projectId,
      userId,
      'canCreate',
    );

    const trimmed = body?.trim() ?? '';
    const uniqueFileIds = Array.from(new Set((fileIds ?? []).filter(Boolean)));
    if (!trimmed && uniqueFileIds.length === 0) {
      throw new BadRequestException('Message or file attachment is required');
    }

    const created = this.messageRepo.create({
      projectId,
      senderId: userId,
      body: trimmed,
    });
    const saved = await this.messageRepo.save(created);

    let attachments: FormattedProjectFile[] = [];
    if (uniqueFileIds.length > 0) {
      attachments = await this.projectFilesService.attachFilesToMessage(
        projectId,
        userId,
        saved.id,
        uniqueFileIds,
      );
    }

    const withSender = await this.messageRepo.findOne({
      where: { id: saved.id },
      relations: { sender: true, attachments: { uploadedBy: true } },
    });
    const formatted = this.formatMessage(withSender ?? saved, attachments);

    await this.ablyService.publishProjectMessage(projectId, formatted);

    await this.notifyProjectMessageRecipients({
      access,
      projectId,
      senderId: userId,
      senderName: formatted.sender?.name || 'A teammate',
      body: trimmed,
      previousBody: null,
      notifyNonMentioned: true,
    });

    return formatted;
  }

  async editMessage(projectId: string, userId: string, messageId: string, body: string) {
    const access = await this.projectAccessService.assertCanWriteTasks(
      projectId,
      userId,
      'canEdit',
    );
    const message = await this.getOwnMessageOrThrow(projectId, userId, messageId);

    if (message.deletedAt) {
      throw new BadRequestException('Cannot edit a deleted message');
    }
    if (this.messageAgeMs(message) > MESSAGE_ACTION_WINDOW_MS) {
      throw new BadRequestException(
        'Messages can only be edited within 2 minutes of sending',
      );
    }

    const trimmed = body?.trim() ?? '';
    if (!trimmed) {
      throw new BadRequestException('Message cannot be empty');
    }

    const previousBody = message.body;
    if (trimmed !== message.body) {
      message.body = trimmed;
      message.editedAt = new Date();
      await this.messageRepo.save(message);
    }

    const withSender = await this.messageRepo.findOne({
      where: { id: message.id },
      relations: { sender: true, attachments: { uploadedBy: true } },
    });
    const formatted = this.formatMessage(withSender ?? message);

    await this.ablyService.publishProjectMessage(projectId, formatted);

    if (trimmed !== previousBody) {
      await this.notifyProjectMessageRecipients({
        access,
        projectId,
        senderId: userId,
        senderName: formatted.sender?.name || 'A teammate',
        body: trimmed,
        previousBody,
        notifyNonMentioned: false,
      });
    }

    return formatted;
  }

  async deleteMessage(
    projectId: string,
    userId: string,
    messageId: string,
  ): Promise<DeleteProjectMessageResult> {
    await this.projectAccessService.assertCanWriteTasks(
      projectId,
      userId,
      'canDelete',
    );
    const message = await this.getOwnMessageOrThrow(projectId, userId, messageId);

    if (message.deletedAt) {
      throw new BadRequestException('Message is already deleted');
    }

    // Within 2 minutes of sending: remove the message entirely.
    // After that: keep a tombstone row so the thread shows
    // "This message was deleted" in place of the original content.
    if (this.messageAgeMs(message) <= MESSAGE_ACTION_WINDOW_MS) {
      await this.messageRepo.remove(message);
      await this.ablyService.publishProjectMessage(
        projectId,
        { id: message.id, projectId },
        'message_deleted',
      );
      return {
        id: message.id,
        projectId,
        hardDeleted: true,
        deletedAt: null,
        message: null,
      };
    }

    message.deletedAt = new Date();
    message.body = '';
    await this.messageRepo.save(message);

    const withSender = await this.messageRepo.findOne({
      where: { id: message.id },
      relations: { sender: true, attachments: { uploadedBy: true } },
    });
    const formatted = this.formatMessage(withSender ?? message);

    await this.ablyService.publishProjectMessage(projectId, formatted);

    return {
      id: message.id,
      projectId,
      hardDeleted: false,
      deletedAt: formatted.deletedAt,
      message: formatted,
    };
  }

  async createRealtimeToken(projectId: string, userId: string) {
    await this.projectAccessService.assertCanReadProject(projectId, userId);
    return this.ablyService.createProjectChatTokenRequest(projectId, userId);
  }

  private async notifyProjectMessageRecipients(params: {
    access: Awaited<ReturnType<ProjectAccessService['assertCanReadProject']>>;
    projectId: string;
    senderId: string;
    senderName: string;
    body: string;
    previousBody: string | null;
    notifyNonMentioned: boolean;
  }) {
    const {
      access,
      projectId,
      senderId,
      senderName,
      body,
      previousBody,
      notifyNonMentioned,
    } = params;

    const memberships = await this.projectMemberRepo.find({
      where: { projectId },
      relations: { user: true },
    });

    const candidates = memberships
      .filter((m) => m.userId !== senderId)
      .map((m) => ({
        userId: m.userId,
        name: m.user?.name,
        email: m.user?.email,
      }));

    // Include org Owners/Admins (they can always read project chat even if not explicitly in project_members)
    if (!access.isPersonal && access.project?.organizationId) {
      const orgMembers = await this.organizationMemberRepo.find({
        where: { organizationId: access.project.organizationId },
        relations: { user: true },
      });
      for (const om of orgMembers) {
        if (
          om.userId !== senderId &&
          !candidates.some((c) => c.userId === om.userId) &&
          (om.role === OrganizationRole.OWNER ||
            om.role === OrganizationRole.ADMIN)
        ) {
          candidates.push({
            userId: om.userId,
            name: om.user?.name,
            email: om.user?.email,
          });
        }
      }
    }

    // Include personal workspace owner if not already listed as a project_member
    const orgOwnerId = access.organization?.ownerId;
    if (
      access.isPersonal &&
      orgOwnerId &&
      orgOwnerId !== senderId &&
      !candidates.some((c) => c.userId === orgOwnerId)
    ) {
      const owner = await this.userRepo.findOne({ where: { id: orgOwnerId } });
      if (owner) {
        candidates.push({
          userId: owner.id,
          name: owner.name,
          email: owner.email,
        });
      }
    }

    if (candidates.length === 0) return;

    const nextMentionedIds = extractMentionedUserIds(body, candidates);
    const prevMentionedSet = new Set(
      previousBody ? extractMentionedUserIds(previousBody, candidates) : [],
    );
    const newlyMentionedIds = nextMentionedIds.filter(
      (id) => !prevMentionedSet.has(id),
    );
    const allMentionedSet = new Set(nextMentionedIds);

    const projectName = access.project?.name || 'project';
    const organizationId = access.isPersonal
      ? null
      : (access.project?.organizationId ?? null);
    const actionUrl = buildProjectChatActionUrl(
      access.project?.organizationId,
      projectId,
      access.isPersonal,
    );
    const preview = body
      ? body.slice(0, 120) + (body.length > 120 ? '…' : '')
      : 'Sent an attachment';

    if (newlyMentionedIds.length > 0) {
      await this.notificationsService.emitToUsers({
        actorId: senderId,
        recipientIds: newlyMentionedIds,
        organizationId,
        projectId,
        boardId: null,
        taskId: null,
        type: NotificationCategory.MENTIONED,
        title: `${senderName} mentioned you in ${projectName}`,
        message: preview,
        actionUrl,
        isUrgentSecurity: false,
      });
    }

    if (notifyNonMentioned) {
      const regularRecipientIds = candidates
        .map((c) => c.userId)
        .filter((id) => !allMentionedSet.has(id));

      if (regularRecipientIds.length > 0) {
        await this.notificationsService.emitToUsers({
          actorId: senderId,
          recipientIds: regularRecipientIds,
          organizationId,
          projectId,
          boardId: null,
          taskId: null,
          type: NotificationCategory.CHAT_MESSAGE,
          title: `New message in ${projectName}`,
          message: `${senderName}: ${preview}`,
          actionUrl,
          isUrgentSecurity: false,
        });
      }
    }
  }

  private messageAgeMs(message: ProjectMessage): number {
    return Date.now() - new Date(message.createdAt).getTime();
  }

  private async getOwnMessageOrThrow(
    projectId: string,
    userId: string,
    messageId: string,
  ): Promise<ProjectMessage> {
    await this.projectAccessService.assertCanReadProject(projectId, userId);

    const message = await this.messageRepo.findOne({
      where: { id: messageId, projectId },
    });
    if (!message) {
      throw new NotFoundException('Message not found');
    }
    if (message.senderId !== userId) {
      throw new ForbiddenException('You can only edit or delete your own messages');
    }
    return message;
  }

  private formatMessage(
    message: ProjectMessage,
    overrideAttachments?: FormattedProjectFile[],
  ): FormattedProjectMessage {
    const attachments =
      overrideAttachments ??
      (message.attachments ?? [])
        .slice()
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        )
        .map((file) => this.projectFilesService.formatFile(file));

    const isDeleted = Boolean(message.deletedAt);

    return {
      id: message.id,
      projectId: message.projectId,
      body: isDeleted ? '' : message.body,
      createdAt: message.createdAt,
      editedAt: message.editedAt ?? null,
      deletedAt: message.deletedAt ?? null,
      sender: {
        id: message.sender?.id ?? message.senderId,
        name: message.sender?.name ?? 'Member',
        email: message.sender?.email ?? '',
      },
      attachments: isDeleted ? [] : attachments,
    };
  }
}
