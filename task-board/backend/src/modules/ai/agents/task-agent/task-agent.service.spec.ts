import { describe, expect, it, vi } from 'vitest';
import { TaskAgentService } from './task-agent.service.js';
import { AiStaticPromptType } from '../../entities/ai-message.entity.js';

describe('TaskAgentService', () => {
  it('routes CONTEXT_QUERY directly to the end without a tool lookup', () => {
    const service = Object.create(
      TaskAgentService.prototype,
    ) as TaskAgentService;

    expect(
      service.shouldContinue({ shouldContinue: 'CONTEXT_QUERY' } as never),
    ).toBe('end');
    expect(
      service.shouldContinue({ shouldContinue: 'TASK_QUERY' } as never),
    ).toBe('actionExecution');
  });

  it('includes structured conversation context in the agent prompt and returns a context answer', async () => {
    const service = Object.create(
      TaskAgentService.prototype,
    ) as TaskAgentService;
    const invoke = vi.fn(async (messages: unknown[]) => {
      capturedMessages = messages;
      return {
        content: JSON.stringify({
          shouldContinue: 'CONTEXT_QUERY',
          taskQuery: '',
          workspaceType: 'ALL',
          taskStatus: null,
          priority: null,
          dateFilter: null,
          aiResponse: 'Fix login bug has the highest priority.',
        }),
      };
    });
    let capturedMessages: unknown[] = [];
    (service as unknown as { model: { invoke: typeof invoke } }).model = {
      invoke,
    };
    const conversationContext = {
      history: [
        { role: 'user', content: 'Show my tasks' },
        { role: 'assistant', content: 'Found 1 task.' },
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

    const result = await service.agentNode(
      {
        userPrompt: 'Which task has the highest priority?',
        organizationId: null,
        projectId: null,
      } as never,
      {
        configurable: {
          chatHistory: conversationContext.history,
          structuredContext: conversationContext.structuredContext,
        },
      } as never,
    );

    const systemMessage = capturedMessages[0] as { content: string };
    expect(systemMessage.content).toContain('STRUCTURED CONVERSATION CONTEXT:');
    expect(systemMessage.content).toContain('Fix login bug');
    expect(systemMessage.content).toContain('"promptType":"SHOW_MY_TASKS"');
    expect(capturedMessages.slice(1)).toEqual([
      ...conversationContext.history,
      {
        role: 'user',
        content: 'Which task has the highest priority?',
      },
    ]);
    expect(result).toEqual({
      shouldContinue: 'CONTEXT_QUERY',
      taskQuery: '',
      workspaceType: 'ALL',
      taskStatus: null,
      priority: null,
      dateFilter: null,
      aiResponse: 'Fix login bug has the highest priority.',
    });
    expect(service.shouldContinue(result as never)).toBe('end');
  });
});
