import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { EmailService } from '../../email/email.service.js';
import {
  OrganizationMember,
  OrganizationRole,
} from '../organizations/entities/organization-member.entity.js';
import {
  Organization,
  WorkspaceType,
} from '../organizations/entities/organization.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { AblyService } from './ably.service.js';
import {
  CreateOrganizationAnnouncementDto,
  PauseNotificationsDto,
  UpdateOrganizationNotificationSettingsDto,
  UpdatePersonalNotificationPreferencesDto,
} from './dto/notification-settings.dto.js';
import { NotificationEntity } from './entities/notification.entity.js';
import { OrganizationNotificationSettingsEntity } from './entities/organization-notification-settings.entity.js';
import {
  UserNotificationPreferencesEntity,
  type UserCategoryOverrides,
} from './entities/user-notification-preferences.entity.js';
import {
  DEFAULT_CATEGORY_PREFERENCES,
  DEFAULT_MANDATORY_RULES,
  NotificationCategory,
  WEEKDAYS,
  cloneCategoryMap,
  type CategoryPreferencesMap,
} from './notification.constants.js';
import {
  computePauseUntil,
  isDndActive,
  resolveEffectivePreferences,
} from './notification-rules.js';

export interface EmitNotificationInput {
  actorId?: string | null;
  recipientIds: string[];
  organizationId?: string | null;
  projectId?: string | null;
  boardId?: string | null;
  taskId?: string | null;
  type: NotificationCategory;
  title: string;
  message: string;
  actionUrl?: string | null;
  isUrgentSecurity?: boolean;
  skipEmail?: boolean;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notificationRepo: Repository<NotificationEntity>,

    @InjectRepository(OrganizationNotificationSettingsEntity)
    private readonly orgSettingsRepo: Repository<OrganizationNotificationSettingsEntity>,

    @InjectRepository(UserNotificationPreferencesEntity)
    private readonly userPrefsRepo: Repository<UserNotificationPreferencesEntity>,

    @InjectRepository(OrganizationMember)
    private readonly orgMemberRepo: Repository<OrganizationMember>,

    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,

    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,

    private readonly ablyService: AblyService,
    private readonly emailService: EmailService,
  ) {}

  private async ensureOrgAdminAccess(
    organizationId: string,
    userId: string,
  ): Promise<Organization> {
    const org = await this.orgRepo.findOne({ where: { id: organizationId } });
    if (!org) {
      throw new NotFoundException('Organization not found');
    }
    if (org.workspaceType === WorkspaceType.PERSONAL) {
      throw new ForbiddenException(
        'Organization notification policy is only available for Organization workspaces',
      );
    }

    const membership = await this.orgMemberRepo.findOne({
      where: { organizationId, userId },
    });

    if (!membership) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    if (
      ![OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(membership.role)
    ) {
      throw new ForbiddenException(
        'Only organization Owner or Admin can manage organization notification settings',
      );
    }

    return org;
  }

  private async getOrCreateOrgSettings(
    organizationId: string,
  ): Promise<OrganizationNotificationSettingsEntity> {
    let existing = await this.orgSettingsRepo.findOne({
      where: { organizationId },
    });
    if (!existing) {
      existing = this.orgSettingsRepo.create({
        organizationId,
        emailNotificationsEnabled: true,
        inAppNotificationsEnabled: true,
        taskNotificationsEnabled: true,
        dueDateRemindersEnabled: true,
        dueDateReminderHoursBefore: 24,
        announcementNotificationsEnabled: true,
        defaultPreferences: cloneCategoryMap(DEFAULT_CATEGORY_PREFERENCES),
        mandatoryRules: cloneCategoryMap(DEFAULT_MANDATORY_RULES),
      });
      existing = await this.orgSettingsRepo.save(existing);
    }
    return existing;
  }

  private async getOrCreateUserPrefs(
    userId: string,
  ): Promise<UserNotificationPreferencesEntity> {
    let existing = await this.userPrefsRepo.findOne({
      where: { userId },
    });
    if (!existing) {
      existing = this.userPrefsRepo.create({
        userId,
        preferences: {},
        dndEnabled: false,
        dndStartTime: '22:00',
        dndEndTime: '08:00',
        dndTimezone: 'UTC',
        dndDays: [...WEEKDAYS],
        pausedUntil: null,
        dndDisableEmail: true,
      });
      existing = await this.userPrefsRepo.save(existing);
    }
    return existing;
  }

  async shouldSendEmailNotification(
    userId: string,
    organizationId: string,
    category: NotificationCategory,
  ): Promise<boolean> {
    const [userPrefs, orgSettings] = await Promise.all([
      this.getOrCreateUserPrefs(userId),
      this.getOrCreateOrgSettings(organizationId),
    ]);
    const preference = resolveEffectivePreferences(orgSettings, userPrefs)[category];
    const dndActive = isDndActive(userPrefs);
    return preference.email && !(dndActive && userPrefs.dndDisableEmail);
  }

  private mergeCategoryPatch(
    base: CategoryPreferencesMap,
    patch?: Partial<Record<NotificationCategory, { inApp?: boolean; email?: boolean }>>,
  ): CategoryPreferencesMap {
    const next = cloneCategoryMap(base);
    if (!patch) return next;

    for (const category of Object.values(NotificationCategory)) {
      const entry = patch[category];
      if (!entry) continue;
      if (typeof entry.inApp === 'boolean') {
        next[category].inApp = entry.inApp;
      }
      if (typeof entry.email === 'boolean') {
        next[category].email = entry.email;
      }
    }
    return next;
  }

  // --- Personal Notifications Inbox ---

  async listNotifications(userId: string, page = 1, limit = 25) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 25));

    const [items, total] = await this.notificationRepo.findAndCount({
      where: { recipientId: userId },
      relations: { actor: true },
      order: { createdAt: 'DESC' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });

    const unreadCount = await this.notificationRepo.count({
      where: { recipientId: userId, isRead: false },
    });

    return {
      data: items.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        actionUrl: n.actionUrl,
        organizationId: n.organizationId,
        projectId: n.projectId,
        boardId: n.boardId,
        taskId: n.taskId,
        isRead: n.isRead,
        readAt: n.readAt,
        suppressedByDnd: n.suppressedByDnd,
        createdAt: n.createdAt,
        actor: n.actor
          ? { id: n.actor.id, name: n.actor.name, email: n.actor.email }
          : null,
      })),
      unreadCount,
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  async markAsRead(userId: string, notificationId: string) {
    const item = await this.notificationRepo.findOne({
      where: { id: notificationId, recipientId: userId },
    });
    if (!item) {
      throw new NotFoundException('Notification not found');
    }
    if (!item.isRead) {
      item.isRead = true;
      item.readAt = new Date();
      await this.notificationRepo.save(item);
    }
    const unreadCount = await this.notificationRepo.count({
      where: { recipientId: userId, isRead: false },
    });
    return { notification: item, unreadCount };
  }

  async markAllAsRead(userId: string) {
    await this.notificationRepo.update(
      { recipientId: userId, isRead: false },
      { isRead: true, readAt: new Date() },
    );
    return { message: 'All notifications marked as read', unreadCount: 0 };
  }

  async clearAll(userId: string) {
    const result = await this.notificationRepo.delete({ recipientId: userId });
    return {
      message: 'All notifications cleared',
      deletedCount: result.affected ?? 0,
      unreadCount: 0,
    };
  }

  // --- Personal Notification Preferences & DND (All Members) ---

  async getPersonalPreferences(userId: string, organizationId?: string) {
    const userPrefs = await this.getOrCreateUserPrefs(userId);

    let orgSettings: OrganizationNotificationSettingsEntity | null = null;
    if (organizationId) {
      const member = await this.orgMemberRepo.findOne({
        where: { organizationId, userId },
      });
      if (!member) {
        throw new ForbiddenException('You are not a member of this organization');
      }
      orgSettings = await this.getOrCreateOrgSettings(organizationId);
    } else {
      const firstMembership = await this.orgMemberRepo.findOne({
        where: { userId },
        order: { joinedAt: 'ASC' },
      });
      if (firstMembership) {
        orgSettings = await this.getOrCreateOrgSettings(firstMembership.organizationId);
      }
    }

    return {
      userId,
      organizationId: orgSettings?.organizationId ?? null,
      rawPreferences: userPrefs.preferences,
      effectivePreferences: resolveEffectivePreferences(orgSettings, userPrefs),
      dnd: {
        enabled: userPrefs.dndEnabled,
        startTime: userPrefs.dndStartTime,
        endTime: userPrefs.dndEndTime,
        timezone: userPrefs.dndTimezone,
        days: userPrefs.dndDays,
        pausedUntil: userPrefs.pausedUntil,
        disableEmail: userPrefs.dndDisableEmail,
        activeNow: isDndActive(userPrefs),
      },
    };
  }

  async updatePersonalPreferences(
    userId: string,
    dto: UpdatePersonalNotificationPreferencesDto,
    organizationId?: string,
  ) {
    const userPrefs = await this.getOrCreateUserPrefs(userId);

    if (dto.preferences) {
      const nextOverrides: UserCategoryOverrides = { ...userPrefs.preferences };
      for (const category of Object.values(NotificationCategory)) {
        const patch = dto.preferences[category];
        if (!patch) continue;
        nextOverrides[category] = {
          ...nextOverrides[category],
          ...(typeof patch.inApp === 'boolean' ? { inApp: patch.inApp } : {}),
          ...(typeof patch.email === 'boolean' ? { email: patch.email } : {}),
        };
      }
      userPrefs.preferences = nextOverrides;
    }

    if (typeof dto.dndEnabled === 'boolean') userPrefs.dndEnabled = dto.dndEnabled;
    if (dto.dndStartTime) userPrefs.dndStartTime = dto.dndStartTime;
    if (dto.dndEndTime) userPrefs.dndEndTime = dto.dndEndTime;
    if (dto.dndTimezone) userPrefs.dndTimezone = dto.dndTimezone;
    if (dto.dndDays) userPrefs.dndDays = dto.dndDays;
    if (typeof dto.dndDisableEmail === 'boolean') {
      userPrefs.dndDisableEmail = dto.dndDisableEmail;
    }

    await this.userPrefsRepo.save(userPrefs);
    return this.getPersonalPreferences(userId, organizationId);
  }

  async pauseNotifications(
    userId: string,
    dto: PauseNotificationsDto,
    organizationId?: string,
  ) {
    const userPrefs = await this.getOrCreateUserPrefs(userId);
    userPrefs.pausedUntil = computePauseUntil(dto.preset);
    if (dto.timezone) {
      userPrefs.dndTimezone = dto.timezone;
    }
    await this.userPrefsRepo.save(userPrefs);
    return this.getPersonalPreferences(userId, organizationId);
  }

  // --- Organization Notification Settings (Owner / Admin Only) ---

  async getOrganizationSettings(organizationId: string, userId: string) {
    await this.ensureOrgAdminAccess(organizationId, userId);
    return this.getOrCreateOrgSettings(organizationId);
  }

  async updateOrganizationSettings(
    organizationId: string,
    userId: string,
    dto: UpdateOrganizationNotificationSettingsDto,
  ) {
    await this.ensureOrgAdminAccess(organizationId, userId);
    const settings = await this.getOrCreateOrgSettings(organizationId);

    if (typeof dto.emailNotificationsEnabled === 'boolean') {
      settings.emailNotificationsEnabled = dto.emailNotificationsEnabled;
    }
    if (typeof dto.inAppNotificationsEnabled === 'boolean') {
      settings.inAppNotificationsEnabled = dto.inAppNotificationsEnabled;
    }
    if (typeof dto.taskNotificationsEnabled === 'boolean') {
      settings.taskNotificationsEnabled = dto.taskNotificationsEnabled;
    }
    if (typeof dto.dueDateRemindersEnabled === 'boolean') {
      settings.dueDateRemindersEnabled = dto.dueDateRemindersEnabled;
    }
    if (typeof dto.dueDateReminderHoursBefore === 'number') {
      settings.dueDateReminderHoursBefore = dto.dueDateReminderHoursBefore;
    }
    if (typeof dto.announcementNotificationsEnabled === 'boolean') {
      settings.announcementNotificationsEnabled = dto.announcementNotificationsEnabled;
    }
    if (dto.defaultPreferences) {
      settings.defaultPreferences = this.mergeCategoryPatch(
        settings.defaultPreferences,
        dto.defaultPreferences,
      );
    }
    if (dto.mandatoryRules) {
      settings.mandatoryRules = this.mergeCategoryPatch(
        settings.mandatoryRules,
        dto.mandatoryRules,
      );
    }

    return this.orgSettingsRepo.save(settings);
  }

  async sendOrganizationAnnouncement(
    organizationId: string,
    actorId: string,
    dto: CreateOrganizationAnnouncementDto,
  ) {
    const org = await this.ensureOrgAdminAccess(organizationId, actorId);
    const members = await this.orgMemberRepo.find({
      where: { organizationId },
    });
    const recipientIds = members.map((m) => m.userId);

    const dispatched = await this.emitToUsers({
      actorId,
      recipientIds,
      organizationId,
      type: dto.category ?? NotificationCategory.ORG_ANNOUNCEMENT,
      title: `${org.name}: ${dto.title.trim()}`,
      message: dto.message.trim(),
      actionUrl: `/organizations/${organizationId}`,
    });

    return {
      message: 'Announcement sent',
      recipientCount: dispatched.length,
    };
  }

  // --- Core Notification Dispatch (PostgreSQL + Ably Realtime + Optional Email) ---

  async emitToUsers(input: EmitNotificationInput): Promise<NotificationEntity[]> {
    const uniqueRecipients = Array.from(
      new Set(input.recipientIds.filter((id) => Boolean(id) && id !== input.actorId)),
    );
    if (uniqueRecipients.length === 0) {
      return [];
    }

    const [orgSettings, users, prefsRows, actor] = await Promise.all([
      input.organizationId
        ? this.getOrCreateOrgSettings(input.organizationId)
        : Promise.resolve(null),
      this.userRepo.find({ where: { id: In(uniqueRecipients) } }),
      this.userPrefsRepo.find({ where: { userId: In(uniqueRecipients) } }),
      input.actorId
        ? this.userRepo.findOne({ where: { id: input.actorId } })
        : Promise.resolve(null),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));
    const prefsMap = new Map(prefsRows.map((p) => [p.userId, p]));
    const savedNotifications: NotificationEntity[] = [];

    for (const recipientId of uniqueRecipients) {
      const recipient = userMap.get(recipientId);
      if (!recipient) continue;

      const userPrefs = prefsMap.get(recipientId) ?? null;
      const effective = resolveEffectivePreferences(orgSettings, userPrefs);
      const channelRule = effective[input.type];
      if (!channelRule) continue;

      const dndActive =
        !input.isUrgentSecurity && userPrefs ? isDndActive(userPrefs) : false;

      const shouldStoreInApp = channelRule.inApp || Boolean(input.isUrgentSecurity);
      const shouldSendEmail =
        !input.skipEmail &&
        (channelRule.email || Boolean(input.isUrgentSecurity)) &&
        !(dndActive && (userPrefs?.dndDisableEmail ?? true));

      let emailSent = false;
      if (shouldSendEmail && recipient.email) {
        try {
          await this.emailService.sendEmail(
            recipient.email,
            input.title,
            `<p>${input.message}</p>`,
          );
          emailSent = true;
        } catch (err) {
          this.logger.warn(
            `Notification email skipped for ${recipient.email}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }

      if (!shouldStoreInApp) {
        continue;
      }

      const entity = this.notificationRepo.create({
        recipientId,
        actorId: input.actorId ?? null,
        organizationId: input.organizationId ?? null,
        projectId: input.projectId ?? null,
        boardId: input.boardId ?? null,
        taskId: input.taskId ?? null,
        type: input.type,
        title: input.title,
        message: input.message,
        actionUrl: input.actionUrl ?? null,
        isRead: false,
        readAt: null,
        emailSent,
        suppressedByDnd: dndActive,
        isUrgentSecurity: Boolean(input.isUrgentSecurity),
      });

      const saved = await this.notificationRepo.save(entity);
      savedNotifications.push(saved);

      const unreadCount = await this.notificationRepo.count({
        where: { recipientId, isRead: false },
      });

      await this.ablyService.publishNotification(recipientId, {
        notification: {
          id: saved.id,
          type: saved.type,
          title: saved.title,
          message: saved.message,
          actionUrl: saved.actionUrl,
          organizationId: saved.organizationId,
          projectId: saved.projectId,
          boardId: saved.boardId,
          taskId: saved.taskId,
          isRead: saved.isRead,
          suppressedByDnd: saved.suppressedByDnd,
          createdAt: saved.createdAt,
          actor: actor ? { id: actor.id, name: actor.name, email: actor.email } : null,
        },
        unreadCount,
        suppressToast: dndActive,
      });
    }

    return savedNotifications;
  }

  async registerPushToken(
    userId: string,
    token: string,
    platform: 'ios' | 'android',
  ): Promise<{ success: boolean }> {
    // Store the push token for the user
    // This could be stored in the user notification preferences or a separate table
    // For now, we'll just log it - in production you'd save to a PushTokenEntity
    console.log(`Registering push token for user ${userId} (${platform}): ${token.slice(0, 20)}...`);
    
    // Update user preferences to include push token
    const prefs = await this.userPrefsRepo.findOne({ where: { userId } });
    if (prefs) {
      // Store push token in a JSON field or separate column
      // This is a placeholder - you'd add a pushToken column to the entity
      await this.userPrefsRepo.update(userId, { 
        // pushToken: token,
        // pushPlatform: platform,
      } as any);
    }
    
    return { success: true };
  }
}
