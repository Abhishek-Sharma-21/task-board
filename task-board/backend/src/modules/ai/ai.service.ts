import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import {
  AiMessage,
  AiMessageRole,
  AiStaticPromptType,
  type AiMessageMetadata,
  type AiStaticResponseMetadata,
} from './entities/ai-message.entity.js';

import { TaskAgentService } from './agents/task-agent/task-agent.service.js';
import { AiConversation } from './entities/ai-conversation.entity.js';
import type {
  AiConversationContext,
  AiStructuredContextMessage,
} from './types/task-agent-types.js';

const CONVERSATION_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const RETENTION_SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000;
const CONVERSATION_LOCK_NAMESPACE = 730001;
const MAX_STATIC_ITEMS = 100;
const MAX_STATIC_ITEMS_BYTES = 200_000;
const MAX_STATIC_SUMMARY_BYTES = 20_000;
const MAX_CONTEXT_HISTORY_MESSAGES = 10;
const MAX_STRUCTURED_MESSAGE_SCAN = 20;
const MAX_STRUCTURED_CONTEXT_MESSAGES = 5;
const MAX_STRUCTURED_CONTEXT_ITEMS = 25;
const MAX_STRUCTURED_CONTEXT_BYTES = 60_000;

const STATIC_PROMPT_CONFIG: Record<
  AiStaticPromptType,
  { label: string; endpoint: string }
> = {
  [AiStaticPromptType.SHOW_MY_TASKS]: {
    label: 'Show my tasks',
    endpoint: 'GET /tasks/my',
  },
  [AiStaticPromptType.SHOW_MY_PROJECTS]: {
    label: 'Show my projects',
    endpoint: 'GET /tasks/dashboard',
  },
  [AiStaticPromptType.SHOW_TODAYS_TASKS]: {
    label: "Show today's tasks",
    endpoint: 'GET /tasks/my',
  },
  [AiStaticPromptType.SHOW_TASK_SUMMARY]: {
    label: 'Show task summary',
    endpoint: 'GET /tasks/dashboard',
  },
};

export interface SaveStaticInteractionInput {
  threadId?: string;
  promptType: AiStaticPromptType;
  items?: Array<Record<string, unknown>>;
  summary?: Record<string, number>;
  total?: number;
}

@Injectable()
export class AiService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AiService.name);
  private retentionTimer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(AiConversation)
    private readonly conversationRepository: Repository<AiConversation>,
    @InjectRepository(AiMessage)
    private readonly messageRepository: Repository<AiMessage>,
    private readonly dataSource: DataSource,
    private readonly taskAgentService: TaskAgentService,
  ) {}

  onModuleInit() {
    this.retentionTimer = setInterval(() => {
      void this.runRetentionSweep();
    }, RETENTION_SWEEP_INTERVAL_MS);

    this.retentionTimer.unref();
    void this.runRetentionSweep();
  }

  onModuleDestroy() {
    if (this.retentionTimer) {
      clearInterval(this.retentionTimer);
      this.retentionTimer = undefined;
    }
  }

  async withConversationLock<T>(
    threadId: string,
    work: () => Promise<T>,
  ): Promise<T> {
    const queryRunner = this.dataSource.createQueryRunner();
    const lockKey = `ai-conversation:${threadId}`;
    let locked = false;

    await queryRunner.connect();
    try {
      await queryRunner.query(
        'SELECT pg_advisory_lock($1, hashtext($2))',
        [CONVERSATION_LOCK_NAMESPACE, lockKey],
      );
      locked = true;
      return await work();
    } finally {
      if (locked) {
        try {
          await queryRunner.query(
            'SELECT pg_advisory_unlock($1, hashtext($2))',
            [CONVERSATION_LOCK_NAMESPACE, lockKey],
          );
        } catch (error) {
          this.logger.warn(
            `Failed to release AI conversation lock for ${threadId}`,
            error instanceof Error ? error.message : undefined,
          );
        }
      }
      await queryRunner.release();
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

  async saveStaticInteraction(
    userId: string,
    input: SaveStaticInteractionInput,
  ) {
    const config = STATIC_PROMPT_CONFIG[input.promptType];

    if (!config) {
      throw new BadRequestException('Unsupported static prompt type');
    }

    const requiresItems =
      input.promptType !== AiStaticPromptType.SHOW_TASK_SUMMARY;
    const items = this.normalizeStaticItems(
      input.items,
      requiresItems,
      input.promptType,
    );
    const summary =
      input.promptType === AiStaticPromptType.SHOW_TASK_SUMMARY
        ? this.normalizeStaticSummary(input.summary)
        : undefined;

    if (input.promptType === AiStaticPromptType.SHOW_TASK_SUMMARY && !summary) {
      throw new BadRequestException(
        'summary is required for SHOW_TASK_SUMMARY',
      );
    }

    const total =
      this.normalizeStaticTotal(input.total) ??
      (items ? items.length : summary?.total);
    const staticResponse: AiStaticResponseMetadata = {
      source: 'STATIC_API',
      promptType: input.promptType,
      endpoint: config.endpoint,
      ...(items !== undefined ? { items } : {}),
      ...(summary !== undefined ? { summary } : {}),
      ...(total !== undefined ? { total } : {}),
    };
    const conversation = await this.getOrCreateConversation(
      userId,
      input.threadId,
    );
    const content = this.buildStaticAssistantContent(
      input.promptType,
      items,
      summary,
      total,
    );
    const savedMessages = await this.saveMessages(
      conversation.id,
      config.label,
      content,
      { staticResponse },
    );
    const userMessage = savedMessages[0];
    const assistantMessage = savedMessages[1];

    if (!userMessage || !assistantMessage) {
      throw new Error('Failed to save static prompt messages');
    }

    return {
      threadId: conversation.threadId,
      userMessage: this.toMessageResponse(userMessage),
      assistantMessage: this.toMessageResponse(assistantMessage),
    };
  }

  private normalizeStaticItems(
    items: Array<Record<string, unknown>> | undefined,
    required: boolean,
    promptType: AiStaticPromptType,
  ) {
    if (items === undefined) {
      if (required) {
        throw new BadRequestException(
          `items is required for ${promptType}`,
        );
      }

      return undefined;
    }

    if (!Array.isArray(items) || items.length > MAX_STATIC_ITEMS) {
      throw new BadRequestException(
        `items must be an array with at most ${MAX_STATIC_ITEMS} entries`,
      );
    }

    for (const item of items) {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) {
        throw new BadRequestException('items must contain only objects');
      }
    }

    let serialized: string;

    try {
      serialized = JSON.stringify(items);
    } catch {
      throw new BadRequestException('items must be JSON serializable');
    }

    if (serialized.length > MAX_STATIC_ITEMS_BYTES) {
      throw new BadRequestException('items payload is too large');
    }

    return items;
  }

  private normalizeStaticSummary(
    summary: Record<string, number> | undefined,
  ) {
    if (summary === undefined) {
      return undefined;
    }

    if (
      typeof summary !== 'object' ||
      summary === null ||
      Array.isArray(summary)
    ) {
      throw new BadRequestException('summary must be an object');
    }

    const normalized: Record<string, number> = {};

    for (const [key, value] of Object.entries(summary)) {
      if (
        !key.trim() ||
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value < 0
      ) {
        throw new BadRequestException(
          'summary values must be finite non-negative numbers',
        );
      }

      normalized[key] = value;
    }

    if (JSON.stringify(normalized).length > MAX_STATIC_SUMMARY_BYTES) {
      throw new BadRequestException('summary payload is too large');
    }

    return normalized;
  }

  private normalizeStaticTotal(total: number | undefined) {
    if (total === undefined) {
      return undefined;
    }

    if (!Number.isInteger(total) || total < 0) {
      throw new BadRequestException(
        'total must be a non-negative integer',
      );
    }

    return total;
  }

  private buildStaticAssistantContent(
    promptType: AiStaticPromptType,
    items: Array<Record<string, unknown>> | undefined,
    summary: Record<string, number> | undefined,
    total: number | undefined,
  ) {
    const count = total ?? items?.length ?? 0;
    const plural = (singular: string, pluralForm: string) =>
      count === 1 ? singular : pluralForm;

    switch (promptType) {
      case AiStaticPromptType.SHOW_MY_TASKS:
        return count === 0
          ? 'No tasks found.'
          : `Found ${count} ${plural('task', 'tasks')}.`;
      case AiStaticPromptType.SHOW_TODAYS_TASKS:
        return count === 0
          ? 'No tasks due today.'
          : `Found ${count} ${plural('task', 'tasks')} due today.`;
      case AiStaticPromptType.SHOW_MY_PROJECTS:
        return count === 0
          ? 'No projects found.'
          : `Found ${count} ${plural('project', 'projects')}.`;
      case AiStaticPromptType.SHOW_TASK_SUMMARY: {
        const summaryValue = (key: string) => {
          const value = summary?.[key];
          return typeof value === 'number' && Number.isFinite(value)
            ? value
            : 0;
        };
        const totalTasks = summaryValue('total');
        const completed = summaryValue('completed');
        const overdue = summaryValue('overdue');
        const dueSoon = summaryValue('dueSoon');

        return `Task summary: ${totalTasks} total, ${completed} completed, ${overdue} overdue, and ${dueSoon} due soon.`;
      }
    }
  }

  private toMessageResponse(message: AiMessage) {
    return {
      id: message.id,
      role: message.role,
      content: message.content,
      createdAt: message.createdAt,
      ...(message.metadata ?? {}),
    };
  }

  async runRetentionSweep() {
    try {
      const deletedCount = await this.cleanupExpiredConversations();

      if (deletedCount > 0) {
        this.logger.log(
          `AI conversation retention sweep: deleted ${deletedCount}`,
        );
      }
    } catch (error) {
      this.logger.error(
        'AI conversation retention sweep failed',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async cleanupExpiredConversations(now = new Date()) {
    const cutoff = new Date(now.getTime() - CONVERSATION_RETENTION_MS);
    const expiredConversations = await this.conversationRepository
      .createQueryBuilder('conversation')
      .select(['conversation.id', 'conversation.threadId'])
      .where('conversation.createdAt <= :cutoff', { cutoff })
      .orderBy('conversation.createdAt', 'ASC')
      .getMany();

    let deletedCount = 0;

    for (const conversation of expiredConversations) {
      try {
        const deleted = await this.withConversationLock(
          conversation.threadId,
          async () => {
            const freshConversation =
              await this.conversationRepository.findOne({
                where: { id: conversation.id },
              });

            if (
              !freshConversation ||
              freshConversation.createdAt.getTime() > cutoff.getTime()
            ) {
              return false;
            }

            await this.taskAgentService.deleteConversationStates([
              freshConversation.threadId,
            ]);

            const result = await this.conversationRepository.delete({
              id: freshConversation.id,
            });

            return (result.affected ?? 0) > 0;
          },
        );

        if (deleted) {
          deletedCount += 1;
        }
      } catch (error) {
        this.logger.error(
          `Failed to delete expired AI conversation ${conversation.threadId}`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    return deletedCount;
  }

  async listConversations(userId: string, cursor?: string, limitParam?: string) {
    const limit = this.normalizeLimit(limitParam, 10, 10);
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

  async deleteConversation(userId: string, threadId: string) {
    return this.withConversationLock(threadId, async () => {
      const conversation = await this.conversationRepository.findOne({
        where: { threadId, userId },
      });

      if (!conversation) {
        throw new NotFoundException('Conversation not found');
      }

      await this.taskAgentService.deleteConversationStates([threadId]);

      const result = await this.conversationRepository.delete({
        id: conversation.id,
      });

      if ((result.affected ?? 0) === 0) {
        throw new NotFoundException('Conversation not found');
      }

      return { message: 'Conversation deleted', threadId };
    });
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

  async getConversationContext(
    userId: string,
    threadId: string,
  ): Promise<AiConversationContext> {
    const conversation = await this.conversationRepository.findOne({
      where: { threadId, userId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    const [historyMessages, structuredMessages] = await Promise.all([
      this.messageRepository
        .createQueryBuilder('message')
        .where('message.conversationId = :conversationId', {
          conversationId: conversation.id,
        })
        .andWhere('message.isVisible = :isVisible', { isVisible: true })
        .orderBy('message.createdAt', 'DESC')
        .addOrderBy('message.id', 'DESC')
        .take(MAX_CONTEXT_HISTORY_MESSAGES)
        .getMany(),
      this.messageRepository
        .createQueryBuilder('message')
        .where('message.conversationId = :conversationId', {
          conversationId: conversation.id,
        })
        .andWhere('message.isVisible = :isVisible', { isVisible: true })
        .andWhere('message.metadata IS NOT NULL')
        .orderBy('message.createdAt', 'DESC')
        .addOrderBy('message.id', 'DESC')
        .take(MAX_STRUCTURED_MESSAGE_SCAN)
        .getMany(),
    ]);

    return {
      history: [...historyMessages].reverse().map((message) => ({
        role:
          message.role === AiMessageRole.USER
            ? ('user' as const)
            : ('assistant' as const),
        content: message.content,
      })),
      structuredContext: this.buildStructuredContext(structuredMessages),
    };
  }

  private buildStructuredContext(messages: AiMessage[]) {
    const entries: AiStructuredContextMessage[] = [];

    for (const message of [...messages].reverse()) {
      const metadata = message.metadata;

      if (!metadata) continue;

      const result =
        Array.isArray(metadata.result) && metadata.result.length > 0
          ? metadata.result
          : undefined;
      const staticResponse = metadata.staticResponse;

      if (!result && !staticResponse) continue;

      const entry: AiStructuredContextMessage = {
        createdAt: message.createdAt.toISOString(),
        content: message.content,
      };

      if (staticResponse) {
        entry.staticResponse = { ...staticResponse };
      }

      if (result) {
        entry.result = [...result];
      }

      entries.push(entry);
    }

    return this.boundStructuredContext(entries);
  }

  private boundStructuredContext(entries: AiStructuredContextMessage[]) {
    const selectedEntries = entries.slice(-MAX_STRUCTURED_CONTEXT_MESSAGES);
    const bounded: AiStructuredContextMessage[] = [];
    let remainingBytes = MAX_STRUCTURED_CONTEXT_BYTES;

    for (let index = selectedEntries.length - 1; index >= 0; index -= 1) {
      const entry = selectedEntries[index];
      let candidate = this.limitStructuredEntryItems(
        entry,
        MAX_STRUCTURED_CONTEXT_ITEMS,
      );
      let size = JSON.stringify(candidate).length;

      if (size > remainingBytes) {
        const sourceItems = candidate.staticResponse?.items ?? candidate.result;

        if (!sourceItems || sourceItems.length === 0) continue;

        let fitted: AiStructuredContextMessage | null = null;

        for (
          let count = sourceItems.length;
          count >= 1;
          count = Math.floor(count / 2)
        ) {
          const attempt = this.limitStructuredEntryItems(entry, count);
          const attemptSize = JSON.stringify(attempt).length;

          if (attemptSize <= remainingBytes) {
            fitted = attempt;
            size = attemptSize;
            break;
          }
        }

        if (!fitted) continue;

        candidate = fitted;
      }

      bounded.unshift(candidate);
      remainingBytes -= size;
    }

    return bounded;
  }

  private limitStructuredEntryItems(
    entry: AiStructuredContextMessage,
    limit: number,
  ): AiStructuredContextMessage {
    if (entry.staticResponse?.items) {
      return {
        ...entry,
        staticResponse: {
          ...entry.staticResponse,
          items: entry.staticResponse.items.slice(0, limit),
        },
      };
    }

    if (entry.result) {
      return {
        ...entry,
        result: entry.result.slice(0, limit),
      };
    }

    return entry;
  }

  private normalizeLimit(
    limitParam?: string,
    defaultLimit = 20,
    maxLimit = 50,
  ) {
    const parsed = Number.parseInt(limitParam ?? '', 10);

    if (Number.isNaN(parsed) || parsed < 1) {
      return defaultLimit;
    }

    return Math.min(parsed, maxLimit);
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
