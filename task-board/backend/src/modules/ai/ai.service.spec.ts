import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AiService } from './ai.service.js';
import {
  AiMessageRole,
  AiStaticPromptType,
} from './entities/ai-message.entity.js';

function createMessageQueryBuilder(result: unknown[]) {
  return {
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getMany: vi.fn().mockResolvedValue(result),
  };
}

function setupService() {
  const conversationRepository = {
    createQueryBuilder: vi.fn(),
    delete: vi.fn(),
    findOne: vi.fn(),
    save: vi.fn(async (value: unknown) => value),
  };
  const messageRepository = {
    createQueryBuilder: vi.fn(),
  };
  const queryRunner = {
    connect: vi.fn(async () => undefined),
    query: vi.fn(async () => undefined),
    release: vi.fn(async () => undefined),
  };
  const dataSource = {
    createQueryRunner: vi.fn(() => queryRunner),
  };
  const taskAgentService = {
    deleteConversationStates: vi.fn(async () => undefined),
  };

  const service = new AiService(
    conversationRepository as never,
    messageRepository as never,
    dataSource as never,
    taskAgentService as never,
  );
  vi.spyOn(
    (service as unknown as { logger: { error: (...args: unknown[]) => void } }).logger,
    'error',
  ).mockImplementation(() => undefined);

  return {
    conversationRepository,
    dataSource,
    messageRepository,
    queryRunner,
    service,
    taskAgentService,
  };
}

describe('AiService', () => {
  it('limits recent conversations to ten per page by default and for larger requests', async () => {
    const { conversationRepository, service } = setupService();
    const queryBuilder = {
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([]),
    };
    conversationRepository.createQueryBuilder.mockReturnValue(queryBuilder);

    await service.listConversations('user-1');
    expect(queryBuilder.take).toHaveBeenLastCalledWith(11);

    queryBuilder.take.mockClear();
    await service.listConversations('user-1', undefined, '50');
    expect(queryBuilder.take).toHaveBeenLastCalledWith(11);
  });

  it('keeps an existing conversation active after a long period of inactivity', async () => {
    const { conversationRepository, service } = setupService();
    const conversation = {
      id: 'conversation-1',
      userId: 'user-1',
      threadId: 'thread-1',
      organizationId: null,
      projectId: null,
      lastActiveAt: new Date('2026-01-01T00:00:00.000Z'),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    conversationRepository.findOne.mockResolvedValue(conversation);
    const previousLastActiveAt = conversation.lastActiveAt.getTime();

    const result = await service.getOrCreateConversation('user-1', 'thread-1');
    const saved = conversationRepository.save.mock.calls[0][0] as {
      lastActiveAt: Date;
    };

    expect(result).toBe(conversation);
    expect(saved.lastActiveAt.getTime()).toBeGreaterThan(previousLastActiveAt);
  });

  it('returns not found when an existing conversation has been deleted', async () => {
    const { conversationRepository, service } = setupService();
    conversationRepository.findOne.mockResolvedValue(null);

    await expect(
      service.getOrCreateConversation('user-1', 'deleted-thread'),
    ).rejects.toThrow(NotFoundException);
  });

  it('acquires and releases the conversation advisory lock around work', async () => {
    const { queryRunner, service } = setupService();
    const events: string[] = [];
    queryRunner.query.mockImplementation(async (sql: string) => {
      events.push(sql.includes('pg_advisory_unlock') ? 'unlock' : 'lock');
      return undefined;
    });

    const result = await service.withConversationLock('thread-1', async () => {
      events.push('work');
      return 42;
    });

    expect(result).toBe(42);
    expect(events).toEqual(['lock', 'work', 'unlock']);
    expect(queryRunner.connect).toHaveBeenCalledOnce();
    expect(queryRunner.release).toHaveBeenCalledOnce();
    expect(queryRunner.query).toHaveBeenNthCalledWith(
      1,
      'SELECT pg_advisory_lock($1, hashtext($2))',
      [730001, 'ai-conversation:thread-1'],
    );
    expect(queryRunner.query).toHaveBeenNthCalledWith(
      2,
      'SELECT pg_advisory_unlock($1, hashtext($2))',
      [730001, 'ai-conversation:thread-1'],
    );
  });

  it('releases the conversation advisory lock when work fails', async () => {
    const { queryRunner, service } = setupService();

    await expect(
      service.withConversationLock('thread-1', async () => {
        throw new Error('work failed');
      }),
    ).rejects.toThrow('work failed');

    expect(queryRunner.query).toHaveBeenCalledWith(
      'SELECT pg_advisory_unlock($1, hashtext($2))',
      [730001, 'ai-conversation:thread-1'],
    );
    expect(queryRunner.release).toHaveBeenCalledOnce();
  });

  it('deletes an owned conversation, its messages, and agent state under lock', async () => {
    const {
      conversationRepository,
      queryRunner,
      service,
      taskAgentService,
    } = setupService();
    conversationRepository.findOne.mockResolvedValue({
      id: 'conversation-1',
      userId: 'user-1',
      threadId: 'thread-1',
    });
    conversationRepository.delete.mockResolvedValue({ affected: 1 });

    const result = await service.deleteConversation('user-1', 'thread-1');

    expect(result).toEqual({
      message: 'Conversation deleted',
      threadId: 'thread-1',
    });
    expect(taskAgentService.deleteConversationStates).toHaveBeenCalledWith([
      'thread-1',
    ]);
    expect(conversationRepository.delete).toHaveBeenCalledWith({
      id: 'conversation-1',
    });
    expect(queryRunner.query).toHaveBeenCalledWith(
      'SELECT pg_advisory_lock($1, hashtext($2))',
      [730001, 'ai-conversation:thread-1'],
    );
  });

  it('does not delete a conversation owned by a different user', async () => {
    const {
      conversationRepository,
      service,
      taskAgentService,
    } = setupService();
    conversationRepository.findOne.mockResolvedValue(null);

    await expect(
      service.deleteConversation('another-user', 'thread-1'),
    ).rejects.toThrow(NotFoundException);

    expect(taskAgentService.deleteConversationStates).not.toHaveBeenCalled();
    expect(conversationRepository.delete).not.toHaveBeenCalled();
  });

  it('deletes conversations based on createdAt after a fixed seven-day retention', async () => {
    const {
      conversationRepository,
      queryRunner,
      service,
      taskAgentService,
    } = setupService();
    const now = new Date('2026-12-24T12:00:00.000Z');
    const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const expired = {
      id: 'conversation-old',
      threadId: 'thread-old',
      createdAt: new Date('2026-12-10T12:00:00.000Z'),
    };
    const queryBuilder = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([expired]),
    };
    conversationRepository.createQueryBuilder.mockReturnValue(queryBuilder);
    conversationRepository.findOne.mockResolvedValue(expired);
    conversationRepository.delete.mockResolvedValue({ affected: 1 });

    const deletedCount = await service.cleanupExpiredConversations(now);

    expect(queryBuilder.where).toHaveBeenCalledWith(
      'conversation.createdAt <= :cutoff',
      { cutoff },
    );
    expect(taskAgentService.deleteConversationStates).toHaveBeenCalledWith([
      'thread-old',
    ]);
    expect(conversationRepository.delete).toHaveBeenCalledWith({
      id: 'conversation-old',
    });
    expect(queryRunner.query).toHaveBeenCalledWith(
      'SELECT pg_advisory_lock($1, hashtext($2))',
      [730001, 'ai-conversation:thread-old'],
    );
    expect(queryRunner.query).toHaveBeenCalledWith(
      'SELECT pg_advisory_unlock($1, hashtext($2))',
      [730001, 'ai-conversation:thread-old'],
    );
    expect(deletedCount).toBe(1);
  });

  it('does not touch a conversation whose activity is still within the retention window', async () => {
    const { conversationRepository, service, taskAgentService } = setupService();
    const now = new Date('2026-12-24T12:00:00.000Z');
    const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const candidate = {
      id: 'conversation-new',
      threadId: 'thread-new',
      createdAt: new Date(cutoff.getTime() + 1),
    };
    const queryBuilder = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([candidate]),
    };
    conversationRepository.createQueryBuilder.mockReturnValue(queryBuilder);
    conversationRepository.findOne.mockResolvedValue(candidate);

    const deletedCount = await service.cleanupExpiredConversations(now);

    expect(taskAgentService.deleteConversationStates).not.toHaveBeenCalled();
    expect(conversationRepository.delete).not.toHaveBeenCalled();
    expect(deletedCount).toBe(0);
  });

  it('does not delete conversation rows when checkpoint cleanup fails', async () => {
    const {
      conversationRepository,
      service,
      taskAgentService,
    } = setupService();
    const now = new Date('2026-12-24T12:00:00.000Z');
    const expired = {
      id: 'conversation-old',
      threadId: 'thread-old',
      createdAt: new Date('2026-12-10T12:00:00.000Z'),
    };
    const queryBuilder = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([expired]),
    };
    conversationRepository.createQueryBuilder.mockReturnValue(queryBuilder);
    conversationRepository.findOne.mockResolvedValue(expired);
    taskAgentService.deleteConversationStates.mockRejectedValue(
      new Error('checkpoint cleanup failed'),
    );

    const deletedCount = await service.cleanupExpiredConversations(now);

    expect(conversationRepository.delete).not.toHaveBeenCalled();
    expect(deletedCount).toBe(0);
  });

  it('saves static prompt results in the same conversation with structured metadata', async () => {
    const { service, taskAgentService } = setupService();
    const conversation = {
      id: 'conversation-1',
      threadId: 'thread-1',
    };
    const items = [
      { taskId: 'task-1', taskName: 'Complete authentication' },
      { taskId: 'task-2', taskName: 'Fix dashboard bugs' },
    ];
    const staticResponse = {
      source: 'STATIC_API' as const,
      promptType: AiStaticPromptType.SHOW_MY_TASKS,
      endpoint: 'GET /tasks/my',
      items,
      total: 2,
    };
    const savedMessages = [
      {
        id: 'user-message',
        role: AiMessageRole.USER,
        content: 'Show my tasks',
        createdAt: new Date('2026-12-24T12:00:00.000Z'),
        metadata: null,
      },
      {
        id: 'assistant-message',
        role: AiMessageRole.ASSISTANT,
        content: 'Found 2 tasks.',
        createdAt: new Date('2026-12-24T12:00:00.001Z'),
        metadata: { staticResponse },
      },
    ];
    const getOrCreateSpy = vi
      .spyOn(service, 'getOrCreateConversation')
      .mockResolvedValue(conversation as never);
    const saveMessagesSpy = vi
      .spyOn(service, 'saveMessages')
      .mockResolvedValue(savedMessages as never);

    const result = await service.saveStaticInteraction('user-1', {
      threadId: 'thread-1',
      promptType: AiStaticPromptType.SHOW_MY_TASKS,
      items,
      total: 2,
    });

    expect(getOrCreateSpy).toHaveBeenCalledWith('user-1', 'thread-1');
    expect(saveMessagesSpy).toHaveBeenCalledWith(
      'conversation-1',
      'Show my tasks',
      'Found 2 tasks.',
      { staticResponse },
    );
    expect(result).toEqual({
      threadId: 'thread-1',
      userMessage: {
        id: 'user-message',
        role: AiMessageRole.USER,
        content: 'Show my tasks',
        createdAt: savedMessages[0].createdAt,
      },
      assistantMessage: {
        id: 'assistant-message',
        role: AiMessageRole.ASSISTANT,
        content: 'Found 2 tasks.',
        createdAt: savedMessages[1].createdAt,
        staticResponse,
      },
    });
    expect(taskAgentService.deleteConversationStates).not.toHaveBeenCalled();
  });

  it('formats and stores task summary static results', async () => {
    const { service } = setupService();
    const conversation = {
      id: 'conversation-1',
      threadId: 'thread-1',
    };
    const summary = {
      total: 3,
      completed: 1,
      overdue: 1,
      dueSoon: 1,
    };
    const staticResponse = {
      source: 'STATIC_API' as const,
      promptType: AiStaticPromptType.SHOW_TASK_SUMMARY,
      endpoint: 'GET /tasks/dashboard',
      summary,
      total: 3,
    };
    vi.spyOn(service, 'getOrCreateConversation').mockResolvedValue(
      conversation as never,
    );
    const saveMessagesSpy = vi
      .spyOn(service, 'saveMessages')
      .mockResolvedValue([
        {
          id: 'user-message',
          role: AiMessageRole.USER,
          content: 'Show task summary',
          createdAt: new Date('2026-12-24T12:00:00.000Z'),
          metadata: null,
        },
        {
          id: 'assistant-message',
          role: AiMessageRole.ASSISTANT,
          content:
            'Task summary: 3 total, 1 completed, 1 overdue, and 1 due soon.',
          createdAt: new Date('2026-12-24T12:00:00.001Z'),
          metadata: { staticResponse },
        },
      ] as never);

    await service.saveStaticInteraction('user-1', {
      promptType: AiStaticPromptType.SHOW_TASK_SUMMARY,
      summary,
    });

    expect(saveMessagesSpy).toHaveBeenCalledWith(
      'conversation-1',
      'Show task summary',
      'Task summary: 3 total, 1 completed, 1 overdue, and 1 due soon.',
      { staticResponse },
    );
  });

  it('rejects a static task prompt without structured items', async () => {
    const { service } = setupService();

    await expect(
      service.saveStaticInteraction('user-1', {
        promptType: AiStaticPromptType.SHOW_MY_TASKS,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('loads owner-scoped chronological history and structured results from earlier messages', async () => {
    const { conversationRepository, messageRepository, service } =
      setupService();
    const conversation = {
      id: 'conversation-1',
      userId: 'user-1',
      threadId: 'thread-1',
    };
    const staticResponse = {
      source: 'STATIC_API' as const,
      promptType: AiStaticPromptType.SHOW_MY_TASKS,
      endpoint: 'GET /tasks/my',
      items: [
        { taskId: 'task-1', taskName: 'Fix login bug', priority: 'High' },
      ],
      total: 1,
    };
    const taskResult = [
      { taskId: 'task-2', taskName: 'Write docs', priority: 'Low' },
    ];
    const historyBuilder = createMessageQueryBuilder([
      {
        id: 'assistant-new',
        role: AiMessageRole.ASSISTANT,
        content: 'Latest answer',
        createdAt: new Date('2026-12-24T12:10:00.000Z'),
        metadata: null,
      },
      {
        id: 'user-old',
        role: AiMessageRole.USER,
        content: 'Latest question',
        createdAt: new Date('2026-12-24T12:09:00.000Z'),
        metadata: null,
      },
    ]);
    const structuredBuilder = createMessageQueryBuilder([
      {
        id: 'empty-result',
        role: AiMessageRole.ASSISTANT,
        content: 'No tasks found.',
        createdAt: new Date('2026-12-24T12:11:00.000Z'),
        metadata: { result: [], awaitingClarification: false },
      },
      {
        id: 'task-query-result',
        role: AiMessageRole.ASSISTANT,
        content: 'Found 1 matching task.',
        createdAt: new Date('2026-12-24T12:05:00.000Z'),
        metadata: { result: taskResult },
      },
      {
        id: 'static-result',
        role: AiMessageRole.ASSISTANT,
        content: 'Found 1 task.',
        createdAt: new Date('2026-12-24T12:00:00.000Z'),
        metadata: { staticResponse },
      },
    ]);
    conversationRepository.findOne.mockResolvedValue(conversation);
    messageRepository.createQueryBuilder
      .mockReturnValueOnce(historyBuilder)
      .mockReturnValueOnce(structuredBuilder);

    const context = await service.getConversationContext('user-1', 'thread-1');

    expect(conversationRepository.findOne).toHaveBeenCalledWith({
      where: { threadId: 'thread-1', userId: 'user-1' },
    });
    expect(historyBuilder.where).toHaveBeenCalledWith(
      'message.conversationId = :conversationId',
      { conversationId: 'conversation-1' },
    );
    expect(historyBuilder.andWhere).toHaveBeenCalledWith(
      'message.isVisible = :isVisible',
      { isVisible: true },
    );
    expect(historyBuilder.take).toHaveBeenCalledWith(10);
    expect(structuredBuilder.andWhere).toHaveBeenCalledWith(
      'message.metadata IS NOT NULL',
    );
    expect(structuredBuilder.take).toHaveBeenCalledWith(20);
    expect(context.history).toEqual([
      { role: 'user', content: 'Latest question' },
      { role: 'assistant', content: 'Latest answer' },
    ]);
    expect(context.structuredContext).toEqual([
      {
        createdAt: '2026-12-24T12:00:00.000Z',
        content: 'Found 1 task.',
        staticResponse,
      },
      {
        createdAt: '2026-12-24T12:05:00.000Z',
        content: 'Found 1 matching task.',
        result: taskResult,
      },
    ]);
  });

  it('rejects conversation context loading for another user', async () => {
    const { conversationRepository, messageRepository, service } =
      setupService();
    conversationRepository.findOne.mockResolvedValue(null);

    await expect(
      service.getConversationContext('user-2', 'thread-1'),
    ).rejects.toThrow(NotFoundException);

    expect(conversationRepository.findOne).toHaveBeenCalledWith({
      where: { threadId: 'thread-1', userId: 'user-2' },
    });
    expect(messageRepository.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('bounds structured context to recent entries and items', async () => {
    const { conversationRepository, messageRepository, service } =
      setupService();
    conversationRepository.findOne.mockResolvedValue({
      id: 'conversation-1',
      userId: 'user-1',
      threadId: 'thread-1',
    });
    const historyBuilder = createMessageQueryBuilder([]);
    const structuredMessages = Array.from({ length: 6 }, (_, index) => ({
      id: `message-${index}`,
      role: AiMessageRole.ASSISTANT,
      content: `Found tasks ${index}.`,
      createdAt: new Date(`2026-12-24T12:0${index}:00.000Z`),
      metadata: {
        staticResponse: {
          source: 'STATIC_API' as const,
          promptType: AiStaticPromptType.SHOW_MY_TASKS,
          endpoint: 'GET /tasks/my',
          items: Array.from({ length: 30 }, (_, itemIndex) => ({
            taskId: `task-${index}-${itemIndex}`,
            taskName: `Task ${itemIndex}`,
            priority: 'High',
          })),
          total: 30,
        },
      },
    })).reverse();
    const structuredBuilder = createMessageQueryBuilder(structuredMessages);
    messageRepository.createQueryBuilder
      .mockReturnValueOnce(historyBuilder)
      .mockReturnValueOnce(structuredBuilder);

    const context = await service.getConversationContext('user-1', 'thread-1');

    expect(context.structuredContext).toHaveLength(5);
    expect(context.structuredContext[0].createdAt).toBe(
      '2026-12-24T12:01:00.000Z',
    );
    expect(context.structuredContext[4].createdAt).toBe(
      '2026-12-24T12:05:00.000Z',
    );
    expect(
      context.structuredContext[4].staticResponse?.items,
    ).toHaveLength(25);
  });
});
