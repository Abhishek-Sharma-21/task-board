import { describe, expect, it, vi } from 'vitest';
import { AiController } from './ai.controller.js';
import { AiStaticPromptType } from './entities/ai-message.entity.js';
import type { AiConversationContext } from './types/task-agent-types.js';

function setupController() {
  const taskAgentService = {
    invoke: vi.fn(async () => ({ aiResponse: 'ok', result: [] })),
    isAwaitingClarification: vi.fn(async () => false),
    resumeChat: vi.fn(async () => ({ aiResponse: 'ok', result: [] })),
  };
  const aiService = {
    getConversationContext: vi.fn(
      async (): Promise<AiConversationContext> => ({
        history: [],
        structuredContext: [],
      }),
    ),
    getOrCreateConversation: vi.fn(async (_userId: string, threadId?: string) => ({
      id: 'conversation-1',
      threadId: threadId ?? 'new-thread',
      organizationId: null,
      projectId: null,
    })),
    saveMessages: vi.fn(async () => []),
    deleteConversation: vi.fn(async (_userId: string, threadId: string) => ({
      message: 'Conversation deleted',
      threadId,
    })),
    saveStaticInteraction: vi.fn(async () => ({
      threadId: 'thread-1',
      userMessage: { id: 'user-message', role: 'USER' },
      assistantMessage: { id: 'assistant-message', role: 'ASSISTANT' },
    })),
    withConversationLock: vi.fn(
      async (_threadId: string, work: () => Promise<unknown>) => work(),
    ),
  };
  const controller = new AiController(
    taskAgentService as never,
    aiService as never,
  );

  return { aiService, controller, taskAgentService };
}

describe('AiController', () => {
  it('deletes a conversation for the authenticated user', async () => {
    const { aiService, controller } = setupController();

    const result = await controller.deleteConversation(
      { user: { sub: 'user-1' } } as never,
      'thread-1',
    );

    expect(aiService.deleteConversation).toHaveBeenCalledWith(
      'user-1',
      'thread-1',
    );
    expect(result).toEqual({
      message: 'Conversation deleted',
      threadId: 'thread-1',
    });
  });

  it('runs the full query flow under the conversation lock for an existing thread', async () => {
    const { aiService, controller, taskAgentService } = setupController();
    let insideLock = false;
    aiService.withConversationLock.mockImplementation(
      async (_threadId: string, work: () => Promise<unknown>) => {
        insideLock = true;
        const result = await work();
        insideLock = false;
        return result;
      },
    );
    aiService.getOrCreateConversation.mockImplementation(async () => {
      expect(insideLock).toBe(true);
      return {
        id: 'conversation-1',
        threadId: 'thread-1',
        organizationId: null,
        projectId: null,
      };
    });
    taskAgentService.invoke.mockImplementation(async () => {
      expect(insideLock).toBe(true);
      return { aiResponse: 'ok', result: [] };
    });
    aiService.saveMessages.mockImplementation(async () => {
      expect(insideLock).toBe(true);
      return [];
    });

    await controller.query(
      { user: { sub: 'user-1' } } as never,
      { message: 'Show tasks', threadId: 'thread-1' },
    );

    expect(aiService.withConversationLock).toHaveBeenCalledWith(
      'thread-1',
      expect.any(Function),
    );
    expect(aiService.saveMessages).toHaveBeenCalledOnce();
  });

  it('passes saved history and structured context to the agent', async () => {
    const { aiService, controller, taskAgentService } = setupController();
    const conversationContext = {
      history: [
        { role: 'user' as const, content: 'Show my tasks' },
        { role: 'assistant' as const, content: 'Found 1 task.' },
      ],
      structuredContext: [
        {
          createdAt: '2026-12-24T12:00:00.000Z',
          content: 'Found 1 task.',
          staticResponse: {
            source: 'STATIC_API' as const,
            promptType: AiStaticPromptType.SHOW_MY_TASKS,
            endpoint: 'GET /tasks/my',
            items: [
              {
                taskId: 'task-1',
                taskName: 'Fix login bug',
                priority: 'High',
              },
            ],
            total: 1,
          },
        },
      ],
    };
    aiService.getConversationContext.mockResolvedValue(conversationContext);

    await controller.query(
      { user: { sub: 'user-1' } } as never,
      { message: 'Which task has the highest priority?', threadId: 'thread-1' },
    );

    expect(aiService.getConversationContext).toHaveBeenCalledWith(
      'user-1',
      'thread-1',
    );
    expect(taskAgentService.invoke).toHaveBeenCalledWith(
      'user-1',
      'Which task has the highest priority?',
      'thread-1',
      { organizationId: undefined, projectId: undefined },
      conversationContext,
    );
  });

  it('passes saved history and structured context when resuming clarification', async () => {
    const { aiService, controller, taskAgentService } = setupController();
    const conversationContext = {
      history: [{ role: 'user' as const, content: 'Show my tasks' }],
      structuredContext: [],
    };
    aiService.getConversationContext.mockResolvedValue(conversationContext);
    taskAgentService.isAwaitingClarification
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    await controller.query(
      { user: { sub: 'user-1' } } as never,
      { message: 'High priority', threadId: 'thread-1' },
    );

    expect(taskAgentService.resumeChat).toHaveBeenCalledWith(
      'thread-1',
      'High priority',
      conversationContext,
    );
  });

  it('does not lock a newly created conversation query', async () => {
    const { aiService, controller } = setupController();

    await controller.query(
      { user: { sub: 'user-1' } } as never,
      { message: 'Show tasks' },
    );

    expect(aiService.withConversationLock).not.toHaveBeenCalled();
    expect(aiService.getOrCreateConversation).toHaveBeenCalledOnce();
  });

  it('persists a static prompt under the conversation lock without invoking the agent', async () => {
    const { aiService, controller, taskAgentService } = setupController();
    let insideLock = false;
    aiService.withConversationLock.mockImplementation(
      async (_threadId: string, work: () => Promise<unknown>) => {
        insideLock = true;
        const result = await work();
        insideLock = false;
        return result;
      },
    );
    aiService.saveStaticInteraction.mockImplementation(async () => {
      expect(insideLock).toBe(true);
      return {
        threadId: 'thread-1',
        userMessage: { id: 'user-message', role: 'USER' },
        assistantMessage: { id: 'assistant-message', role: 'ASSISTANT' },
      };
    });
    const dto = {
      threadId: 'thread-1',
      promptType: AiStaticPromptType.SHOW_MY_TASKS,
      items: [{ taskId: 'task-1', taskName: 'Fix login bug' }],
      total: 1,
    };

    const result = await controller.recordStaticPrompt(
      { user: { sub: 'user-1' } } as never,
      dto,
    );

    expect(aiService.withConversationLock).toHaveBeenCalledWith(
      'thread-1',
      expect.any(Function),
    );
    expect(aiService.saveStaticInteraction).toHaveBeenCalledWith('user-1', dto);
    expect(result.threadId).toBe('thread-1');
    expect(taskAgentService.invoke).not.toHaveBeenCalled();
    expect(taskAgentService.resumeChat).not.toHaveBeenCalled();
    expect(taskAgentService.isAwaitingClarification).not.toHaveBeenCalled();
  });

  it('does not lock static prompt persistence for a new conversation', async () => {
    const { aiService, controller, taskAgentService } = setupController();
    const dto = {
      promptType: AiStaticPromptType.SHOW_TASK_SUMMARY,
      summary: { total: 2, completed: 1, overdue: 0, dueSoon: 1 },
    };

    await controller.recordStaticPrompt(
      { user: { sub: 'user-1' } } as never,
      dto,
    );

    expect(aiService.withConversationLock).not.toHaveBeenCalled();
    expect(aiService.saveStaticInteraction).toHaveBeenCalledWith('user-1', dto);
    expect(taskAgentService.invoke).not.toHaveBeenCalled();
  });
});
