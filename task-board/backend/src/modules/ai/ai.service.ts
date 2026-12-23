import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import {
  AiMessage,
  AiMessageRole,
  type AiMessageMetadata,
} from './entities/ai-message.entity.js';

import { AiConversation } from './entities/ai-conversation.entity.js';

const INACTIVITY_TIMEOUT_MINUTES = 30;
const INACTIVITY_TIMEOUT_MS = INACTIVITY_TIMEOUT_MINUTES * 60 * 1000;
const CONVERSATION_RETENTION_MS = 15 * 24 * 60 * 60 * 1000;
const LIFECYCLE_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

@Injectable()
export class AiService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AiService.name);
  private lifecycleTimer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(AiConversation)
    private readonly conversationRepository: Repository<AiConversation>,
    @InjectRepository(AiMessage)
    private readonly messageRepository: Repository<AiMessage>,
  ) {}

  onModuleInit() {
    this.lifecycleTimer = setInterval(() => {
      void this.runLifecycleSweep();
    }, LIFECYCLE_SWEEP_INTERVAL_MS);

    this.lifecycleTimer.unref();
    void this.runLifecycleSweep();
  }

  onModuleDestroy() {
    if (this.lifecycleTimer) {
      clearInterval(this.lifecycleTimer);
      this.lifecycleTimer = undefined;
    }
  }

  async getOrCreateConversation(
    userId: string,
    threadId?: string,
    context?: {
      organizationId?: string;
      projectId?: string;
    },
  ) {
    if (threadId) {
      const conversation = await this.conversationRepository.findOne({
        where: {
          threadId,
          userId,
        },
      });

      if (!conversation) {
        throw new NotFoundException('Conversation not found');
      }

      await this.settleInactivity(conversation);

      if (conversation.endedAt) {
        throw new BadRequestException('This conversation has ended');
      }

      conversation.lastActiveAt = new Date();

      await this.conversationRepository.save(conversation);

      return conversation;
    }

    const conversation = this.conversationRepository.create({
      userId,
      threadId: randomUUID(),
      organizationId: context?.organizationId ?? null,
      projectId: context?.projectId ?? null,
    });

    return this.conversationRepository.save(conversation);
  }

  async endConversation(userId: string, threadId: string) {
    const conversation = await this.conversationRepository.findOne({
      where: { threadId, userId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    if (!conversation.endedAt) {
      conversation.endedAt = new Date();
      await this.conversationRepository.save(conversation);
    }

    return {
      threadId: conversation.threadId,
      endedAt: conversation.endedAt,
    };
  }

  async runLifecycleSweep() {
    try {
      const endedCount = await this.endInactiveConversations();
      const deletedCount = await this.cleanupEndedConversations();

      if (endedCount > 0 || deletedCount > 0) {
        this.logger.log(
          `AI conversation lifecycle sweep: ended ${endedCount}, deleted ${deletedCount}`,
        );
      }
    } catch (error) {
      this.logger.error(
        'AI conversation lifecycle sweep failed',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async endInactiveConversations() {
    const cutoff = new Date(Date.now() - INACTIVITY_TIMEOUT_MS);

    const result = await this.conversationRepository
      .createQueryBuilder()
      .update(AiConversation)
      .set({
        endedAt: () =>
          `"lastActiveAt" + INTERVAL '${INACTIVITY_TIMEOUT_MINUTES} minutes'`,
      })
      .where('"endedAt" IS NULL')
      .andWhere('"lastActiveAt" < :cutoff', { cutoff })
      .execute();

    return result.affected ?? 0;
  }

  async cleanupEndedConversations() {
    const cutoff = new Date(Date.now() - CONVERSATION_RETENTION_MS);

    const result = await this.conversationRepository.delete({
      endedAt: LessThan(cutoff),
    });

    return result.affected ?? 0;
  }

  async listConversations(userId: string, cursor?: string, limitParam?: string) {
    const limit = this.normalizeLimit(limitParam);
    const decodedCursor = cursor ? this.decodeConversationCursor(cursor) : null;

    const query = this.conversationRepository
      .createQueryBuilder('conversation')
      .where('conversation.userId = :userId', { userId })
      .orderBy('conversation.lastActiveAt', 'DESC')
      .addOrderBy('conversation.id', 'DESC')
      .take(limit + 1);

    if (decodedCursor) {
      query.andWhere(
        '(conversation.lastActiveAt < :cursorLastActiveAt OR (conversation.lastActiveAt = :cursorLastActiveAt AND conversation.id < :cursorId))',
        {
          cursorLastActiveAt: decodedCursor.lastActiveAt,
          cursorId: decodedCursor.id,
        },
      );
    }

    const rows = await query.getMany();
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const oldestConversation = page[page.length - 1];

    for (const conversation of page) {
      await this.settleInactivity(conversation);
    }

    const conversationIds = page.map((conversation) => conversation.id);
    const latestMessageByConversation = new Map<string, AiMessage>();
    const firstUserMessageByConversation = new Map<string, AiMessage>();

    if (conversationIds.length > 0) {
      const [latestMessages, firstUserMessages] = await Promise.all([
        this.messageRepository
          .createQueryBuilder('message')
          .distinctOn(['message.conversationId'])
          .where('message.conversationId IN (:...conversationIds)', {
            conversationIds,
          })
          .andWhere('message.isVisible = :isVisible', { isVisible: true })
          .orderBy('message.conversationId', 'ASC')
          .addOrderBy('message.createdAt', 'DESC')
          .addOrderBy('message.id', 'DESC')
          .getMany(),
        this.messageRepository
          .createQueryBuilder('message')
          .distinctOn(['message.conversationId'])
          .where('message.conversationId IN (:...conversationIds)', {
            conversationIds,
          })
          .andWhere('message.isVisible = :isVisible', { isVisible: true })
          .andWhere('message.role = :role', { role: AiMessageRole.USER })
          .orderBy('message.conversationId', 'ASC')
          .addOrderBy('message.createdAt', 'ASC')
          .addOrderBy('message.id', 'ASC')
          .getMany(),
      ]);

      for (const message of latestMessages) {
        latestMessageByConversation.set(message.conversationId, message);
      }

      for (const message of firstUserMessages) {
        firstUserMessageByConversation.set(message.conversationId, message);
      }
    }

    return {
      data: page.map((conversation) => {
        const latestMessage = latestMessageByConversation.get(conversation.id);
        const firstUserMessage = firstUserMessageByConversation.get(
          conversation.id,
        );
        const title =
          conversation.title?.trim() ||
          (firstUserMessage
            ? this.truncateText(firstUserMessage.content, 150)
            : '') ||
          'New conversation';

        return {
          threadId: conversation.threadId,
          title,
          preview: latestMessage
            ? this.truncateText(latestMessage.content, 140)
            : '',
          lastActiveAt: conversation.lastActiveAt,
          endedAt: conversation.endedAt,
          createdAt: conversation.createdAt,
        };
      }),
      nextCursor:
        hasMore && oldestConversation
          ? this.encodeConversationCursor(oldestConversation)
          : null,
      hasMore,
    };
  }

  async saveMessages(
    conversationId: string,
    userMessage: string,
    aiResponse: string,
    metadata?: AiMessageMetadata,
  ) {
    const baseTime = Date.now();
    const messages = this.messageRepository.create([
      {
        conversationId,
        role: AiMessageRole.USER,
        content: userMessage,
        metadata: null,
        createdAt: new Date(baseTime),
      },
      {
        conversationId,
        role: AiMessageRole.ASSISTANT,
        content: aiResponse,
        metadata: metadata ?? null,
        createdAt: new Date(baseTime + 1),
      },
    ]);

    const savedMessages = await this.messageRepository.save(messages);
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId },
    });
    const generatedTitle =
      conversation && !conversation.title
        ? this.truncateText(userMessage, 150)
        : '';

    await this.conversationRepository.update(
      { id: conversationId },
      {
        lastActiveAt: new Date(),
        ...(generatedTitle ? { title: generatedTitle } : {}),
      },
    );

    return savedMessages;
  }

  async getMessages(
    userId: string,
    threadId: string,
    cursor?: string,
    limitParam?: string,
  ) {
    const conversation = await this.conversationRepository.findOne({
      where: { threadId, userId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    await this.settleInactivity(conversation);

    const limit = this.normalizeLimit(limitParam);
    const decodedCursor = cursor ? this.decodeCursor(cursor) : null;

    const query = this.messageRepository
      .createQueryBuilder('message')
      .where('message.conversationId = :conversationId', {
        conversationId: conversation.id,
      })
      .andWhere('message.isVisible = :isVisible', { isVisible: true })
      .orderBy('message.createdAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .take(limit + 1);

    if (decodedCursor) {
      query.andWhere(
        '(message.createdAt < :cursorCreatedAt OR (message.createdAt = :cursorCreatedAt AND message.id < :cursorId))',
        {
          cursorCreatedAt: decodedCursor.createdAt,
          cursorId: decodedCursor.id,
        },
      );
    }

    const rows = await query.getMany();
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const oldestMessage = page[page.length - 1];

    return {
      threadId,
      endedAt: conversation.endedAt,
      data: page.reverse().map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        createdAt: message.createdAt,
        ...(message.metadata ?? {}),
      })),
      nextCursor:
        hasMore && oldestMessage ? this.encodeCursor(oldestMessage) : null,
      hasMore,
    };
  }

  private async settleInactivity(conversation: AiConversation) {
    if (!conversation.endedAt && this.isInactive(conversation)) {
      conversation.endedAt = new Date(
        conversation.lastActiveAt.getTime() + INACTIVITY_TIMEOUT_MS,
      );

      await this.conversationRepository.save(conversation);
    }
  }

  private isInactive(conversation: AiConversation) {
    return (
      Date.now() - conversation.lastActiveAt.getTime() >= INACTIVITY_TIMEOUT_MS
    );
  }

  private normalizeLimit(limitParam?: string) {
    const parsed = Number.parseInt(limitParam ?? '', 10);

    if (Number.isNaN(parsed) || parsed < 1) {
      return 20;
    }

    return Math.min(parsed, 50);
  }

  private encodeConversationCursor(conversation: AiConversation) {
    const payload = JSON.stringify({
      lastActiveAt: conversation.lastActiveAt.toISOString(),
      id: conversation.id,
    });

    return Buffer.from(payload, 'utf8').toString('base64url');
  }

  private decodeConversationCursor(cursor: string) {
    try {
      const parsed: unknown = JSON.parse(
        Buffer.from(cursor, 'base64url').toString('utf8'),
      );

      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        typeof (parsed as Record<string, unknown>).lastActiveAt !== 'string' ||
        typeof (parsed as Record<string, unknown>).id !== 'string'
      ) {
        throw new Error('Invalid cursor payload');
      }

      const lastActiveAt = new Date(
        (parsed as Record<string, string>).lastActiveAt,
      );

      if (Number.isNaN(lastActiveAt.getTime())) {
        throw new Error('Invalid cursor date');
      }

      return {
        lastActiveAt,
        id: (parsed as Record<string, string>).id,
      };
    } catch {
      throw new BadRequestException('Invalid pagination cursor');
    }
  }

  private truncateText(value: string, maxLength: number) {
    const normalized = value.replace(/\s+/g, ' ').trim();

    if (normalized.length <= maxLength) {
      return normalized;
    }

    return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
  }

  private encodeCursor(message: AiMessage) {
    const payload = JSON.stringify({
      createdAt: message.createdAt.toISOString(),
      id: message.id,
    });

    return Buffer.from(payload, 'utf8').toString('base64url');
  }

  private decodeCursor(cursor: string) {
    try {
      const parsed: unknown = JSON.parse(
        Buffer.from(cursor, 'base64url').toString('utf8'),
      );

      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        typeof (parsed as Record<string, unknown>).createdAt !== 'string' ||
        typeof (parsed as Record<string, unknown>).id !== 'string'
      ) {
        throw new Error('Invalid cursor payload');
      }

      const createdAt = new Date((parsed as Record<string, string>).createdAt);

      if (Number.isNaN(createdAt.getTime())) {
        throw new Error('Invalid cursor date');
      }

      return {
        createdAt,
        id: (parsed as Record<string, string>).id,
      };
    } catch {
      throw new BadRequestException('Invalid pagination cursor');
    }
  }
}
