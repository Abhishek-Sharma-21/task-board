import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AiConversation } from './entities/ai-conversation.entity.js';
import {
  AiMessage,
  AiMessageRole,
  AiStaticPromptType,
} from './entities/ai-message.entity.js';
import type { AiStaticResponseMetadata } from './entities/ai-message.entity.js';
import type { RecordStaticPromptDto } from './dtos/record-static-prompt.dto.js';

import { TaskAgentService } from './agents/task-agent/task-agent.service.js';

const MAX_STATIC_ITEMS = 100;
const MAX_STATIC_ITEMS_BYTES = 200_000;
const MAX_STATIC_SUMMARY_BYTES = 20_000;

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

@Injectable()
export class AiService {
  constructor(
    @InjectRepository(AiConversation)
    private readonly conversationRepository: Repository<AiConversation>,

    @InjectRepository(AiMessage)
    private readonly messageRepository: Repository<AiMessage>,

    private readonly taskAgentService: TaskAgentService,
  ) {}

  async query(
    userId: string,
    message: string,
    threadId?: string,
    signal?: AbortSignal,
  ) {
    signal?.throwIfAborted();

    let conversation: AiConversation;

    if (threadId) {
      const existingConversation = await this.conversationRepository.findOne({
        where: {
          id: threadId,
          userId,
        },
      });

      signal?.throwIfAborted();

      if (!existingConversation) {
        throw new NotFoundException('Conversation not found.');
      }

      conversation = existingConversation;
    } else {
      conversation = this.conversationRepository.create({
        userId,
        title: message.trim().slice(0, 200) || 'New conversation',
      });

      conversation = await this.conversationRepository.save(conversation);
    }

    signal?.throwIfAborted();

    const userMessage = this.messageRepository.create({
      conversationId: conversation.id,
      role: AiMessageRole.USER,
      content: message,
    });

    await this.messageRepository.save(userMessage);

    signal?.throwIfAborted();

    const history = await this.messageRepository.find({
      where: {
        conversationId: conversation.id,
      },
      order: {
        createdAt: 'ASC',
      },
    });

    signal?.throwIfAborted();

    const result = await this.taskAgentService.invoke(
      userId,
      message,
      history,
      signal,
    );

    signal?.throwIfAborted();

    const assistantMessage = this.messageRepository.create({
      conversationId: conversation.id,
      role: AiMessageRole.ASSISTANT,
      content: result.response,
    });

    await this.messageRepository.save(assistantMessage);
    await this.conversationRepository.update(conversation.id, {
      updatedAt: new Date(),
    });

    return {
      threadId: conversation.id,
      response: result.response,
      toolResults: result.toolResults,
    };
  }

  async saveStaticInteraction(userId: string, input: RecordStaticPromptDto) {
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
      throw new BadRequestException('summary is required for SHOW_TASK_SUMMARY');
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
    const content = this.buildStaticAssistantContent(
      input.promptType,
      items,
      summary,
      total,
    );

    const saved = await this.conversationRepository.manager.transaction(
      async (manager) => {
        const conversationRepository = manager.getRepository(AiConversation);
        const messageRepository = manager.getRepository(AiMessage);
        let conversation: AiConversation | null = null;

        if (input.threadId) {
          conversation = await conversationRepository.findOne({
            where: {
              id: input.threadId,
              userId,
            },
          });

          if (!conversation) {
            throw new NotFoundException('Conversation not found.');
          }
        } else {
          conversation = await conversationRepository.save(
            conversationRepository.create({
              userId,
              title: config.label.slice(0, 200),
            }),
          );
        }

        const baseTime = Date.now();
        const messages = messageRepository.create([
          {
            conversationId: conversation.id,
            role: AiMessageRole.USER,
            content: config.label,
            metadata: null,
            createdAt: new Date(baseTime),
          },
          {
            conversationId: conversation.id,
            role: AiMessageRole.ASSISTANT,
            content,
            metadata: { staticResponse },
            createdAt: new Date(baseTime + 1),
          },
        ]);
        const savedMessages = await messageRepository.save(messages);
        await conversationRepository.update(conversation.id, {
          updatedAt: new Date(),
        });

        return {
          conversation,
          userMessage: savedMessages[0],
          assistantMessage: savedMessages[1],
        };
      },
    );

    if (!saved.userMessage || !saved.assistantMessage) {
      throw new Error('Failed to save static prompt messages.');
    }

    return {
      threadId: saved.conversation.id,
      userMessage: this.toMessageResponse(saved.userMessage),
      assistantMessage: this.toMessageResponse(saved.assistantMessage),
    };
  }

  async getRecentConversations(
    userId: string,
    page: number = 1,
    limit: number = 10,
  ) {
    const currentPage = Math.max(Number(page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(limit) || 10, 1), 50);

    const [conversations, total] =
      await this.conversationRepository.findAndCount({
        where: { userId },
        order: {
          updatedAt: 'DESC',
          id: 'DESC',
        },
        skip: (currentPage - 1) * pageSize,
        take: pageSize,
      });

    return {
      data: conversations.map((conversation) => ({
        threadId: conversation.id,
        title: conversation.title,
        createdAt: conversation.createdAt,
        lastActiveAt: conversation.updatedAt,
        updatedAt: conversation.updatedAt,
      })),
      pagination: {
        total,
        page: currentPage,
        limit: pageSize,
        totalPages: Math.ceil(total / pageSize),
        hasNextPage: currentPage * pageSize < total,
        hasPreviousPage: currentPage > 1,
      },
    };
  }

  async getConversationMessages(userId: string, threadId: string) {
    const conversation = await this.conversationRepository.findOne({
      where: {
        id: threadId,
        userId,
      },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found.');
    }

    const messages = await this.messageRepository.find({
      where: {
        conversationId: conversation.id,
      },
      order: {
        createdAt: 'ASC',
      },
    });

    return {
      threadId: conversation.id,
      title: conversation.title,
      messages: messages.map((message) => this.toMessageResponse(message)),
    };
  }

  async deleteConversation(userId: string, threadId: string) {
    const conversation = await this.conversationRepository.findOne({
      where: {
        id: threadId,
        userId,
      },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found.');
    }

    // Delete all messages belonging to this conversation.
    await this.messageRepository.delete({
      conversationId: threadId,
    });

    // Delete the conversation.
    await this.conversationRepository.delete({
      id: threadId,
      userId,
    });

    return {
      message: 'Conversation deleted successfully.',
      threadId,
    };
  }

  private normalizeStaticItems(
    items: Array<Record<string, unknown>> | undefined,
    required: boolean,
    promptType: AiStaticPromptType,
  ) {
    if (items === undefined) {
      if (required) {
        throw new BadRequestException(`items is required for ${promptType}`);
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
      throw new BadRequestException('total must be a non-negative integer');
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
          ? 'You do not have any tasks yet.'
          : `Here are your ${count} ${plural('task', 'tasks')}.`;
      case AiStaticPromptType.SHOW_TODAYS_TASKS:
        return count === 0
          ? 'You have no tasks due today.'
          : `You have ${count} ${plural('task', 'tasks')} due today.`;
      case AiStaticPromptType.SHOW_MY_PROJECTS:
        return count === 0
          ? 'You do not have any projects yet.'
          : `Here are your ${count} ${plural('project', 'projects')}.`;
      case AiStaticPromptType.SHOW_TASK_SUMMARY: {
        const summaryValue = (key: string) => {
          const value = summary?.[key];
          return typeof value === 'number' && Number.isFinite(value)
            ? value
            : 0;
        };

        return `You have ${summaryValue('total')} ${plural('task', 'tasks')}: ${summaryValue('completed')} completed, ${summaryValue('overdue')} overdue, and ${summaryValue('dueSoon')} due soon.`;
      }
    }
  }

  private toMessageResponse(message: AiMessage) {
    const metadata = message.metadata ?? {};

    return {
      id: message.id,
      role: message.role,
      content: message.content,
      createdAt: message.createdAt,
      ...metadata,
    };
  }
}
