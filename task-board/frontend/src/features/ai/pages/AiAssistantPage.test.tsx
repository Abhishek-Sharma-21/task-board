import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { tasksApi } from '../../tasks/api/tasks.api';
import type {
  DashboardOverviewResponse,
  DashboardProjectItem,
  MyTaskItem,
} from '../../tasks/types/task.types';
import { aiApi } from '../api/ai.api';
import { useAiStore } from '../store/ai.store';
import {
  STATIC_PROMPT_LABELS,
  type AiConversationsResponse,
  type AiMessagesResponse,
  type AiQueryResponse,
  type AiRecordStaticPromptResponse,
  type AiStaticPromptType,
  type AiTaskResult,
} from '../types/ai.types';
import { AiAssistantPage } from './AiAssistantPage';

const TODO_TASK: AiTaskResult = {
  taskId: 'task-1',
  taskName: 'Fix login bug',
  projectName: 'Website Redesign',
  projectId: 'proj-1',
  boardId: 'board-1',
  organizationId: 'org-1',
  organizationName: 'Acme Org',
  workspaceType: 'ORGANIZATION',
  priority: 'High',
  status: 'TODO',
  dueDate: null,
};

const MY_TASK: MyTaskItem = {
  id: 'task-1',
  projectId: 'proj-1',
  boardId: 'board-1',
  boardColumnId: 'col-1',
  parentTaskId: null,
  title: 'Fix login bug',
  description: null,
  priority: 'High',
  startDate: null,
  dueDate: null,
  position: 0,
  estimateMinutes: null,
  completedAt: null,
  createdById: 'u1',
  createdAt: '2026-12-24T09:00:00.000Z',
  updatedAt: '2026-12-24T09:00:00.000Z',
  assignees: [],
  labels: [],
  dependencies: [],
  subtasks: [],
  organizationId: 'org-1',
  organizationName: 'Acme Org',
  workspaceType: 'ORGANIZATION',
  projectName: 'Website Redesign',
  boardName: 'Main Board',
  columnName: 'To Do',
  columnType: 'TODO',
};

const DASHBOARD_PROJECT: DashboardProjectItem = {
  id: 'proj-1',
  organizationId: 'org-1',
  organizationName: 'Acme Org',
  workspaceType: 'ORGANIZATION',
  name: 'Website Redesign',
  description: 'Rebuild the marketing site.',
  status: 'Active',
  priority: 'High',
  startDate: null,
  dueDate: null,
  archivedAt: null,
  boardCount: 2,
  taskCount: 5,
};

function makeMyTask(overrides: Partial<MyTaskItem>): MyTaskItem {
  return { ...MY_TASK, ...overrides };
}

function makeStaticRecordResponse(options: {
  promptType: AiStaticPromptType;
  items?: Array<Record<string, unknown>>;
  summary?: Record<string, number>;
  total?: number;
  content?: string;
  threadId?: string;
}): AiRecordStaticPromptResponse {
  const endpoint =
    options.promptType === 'SHOW_MY_PROJECTS' ||
    options.promptType === 'SHOW_TASK_SUMMARY'
      ? 'GET /tasks/dashboard'
      : 'GET /tasks/my';
  const threadId = options.threadId ?? 'thread-static-1';

  return {
    threadId,
    userMessage: {
      id: `user-${threadId}`,
      role: 'USER',
      content: STATIC_PROMPT_LABELS[options.promptType],
      createdAt: '2026-12-24T12:00:00.000Z',
    },
    assistantMessage: {
      id: `assistant-${threadId}`,
      role: 'ASSISTANT',
      content: options.content ?? 'Found 1 task.',
      createdAt: '2026-12-24T12:00:00.001Z',
      staticResponse: {
        source: 'STATIC_API',
        promptType: options.promptType,
        endpoint,
        ...(options.items ? { items: options.items } : {}),
        ...(options.summary ? { summary: options.summary } : {}),
        ...(options.total !== undefined ? { total: options.total } : {}),
      },
    },
  };
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

function renderPage(initialEntry = '/ai') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LocationProbe />
      <Routes>
        <Route path="/ai" element={<AiAssistantPage />} />
        <Route path="/ai/:threadId" element={<AiAssistantPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AiAssistantPage', () => {
  let conversationsSpy: MockInstance<typeof aiApi.getConversations>;

  beforeEach(() => {
    useAiStore.getState().reset();
    useAuthStore.setState({
      user: { id: 'u1', name: 'Rahul', email: 'rahul@example.com', platformRole: 'USER' },
      accessToken: 'tok-1',
    });
    conversationsSpy = vi
      .spyOn(aiApi, 'getConversations')
      .mockResolvedValue({ data: [], nextCursor: null, hasMore: false });
  });

  afterEach(() => {
    cleanup();
    useAiStore.getState().reset();
    vi.restoreAllMocks();
  });

  it('loads static tasks directly, persists them, renders cards, and links to the board', async () => {
    const listSpy = vi.spyOn(tasksApi, 'listMy').mockResolvedValue([MY_TASK]);
    const recordSpy = vi
      .spyOn(aiApi, 'recordStaticPrompt')
      .mockResolvedValue(
        makeStaticRecordResponse({
          promptType: 'SHOW_MY_TASKS',
          items: [TODO_TASK as unknown as Record<string, unknown>],
          total: 1,
        }),
      );
    const querySpy = vi.spyOn(aiApi, 'query');

    renderPage();

    expect(screen.getByText('How can I help with your tasks?')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show my tasks' }));

    expect(await screen.findByText('Found 1 task.')).toBeTruthy();
    expect(screen.getByText('Fix login bug')).toBeTruthy();
    expect(screen.getByText('High')).toBeTruthy();
    expect(screen.getByText('To Do')).toBeTruthy();
    expect(screen.getByText('Website Redesign')).toBeTruthy();
    expect(screen.getByText('Acme Org')).toBeTruthy();

    const boardLink = screen.getByRole('link', { name: 'Open Fix login bug in board' });
    expect(boardLink.getAttribute('href')).toBe(
      '/organizations/org-1/projects/proj-1/board?boardId=board-1',
    );

    expect(listSpy).toHaveBeenCalledWith('tok-1');
    expect(recordSpy).toHaveBeenCalledWith(
      {
        promptType: 'SHOW_MY_TASKS',
        items: [TODO_TASK],
        total: 1,
      },
      'tok-1',
    );
    expect(querySpy).not.toHaveBeenCalled();
    expect(
      screen.getByRole('group', { name: 'Quick prompts' }),
    ).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe(
        '/ai/thread-static-1',
      );
    });
  });

  it('filters today\'s static tasks on the client before persisting', async () => {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const todayTask = makeMyTask({
      id: 'task-today',
      title: 'Submit report',
      dueDate: today.toISOString(),
    });
    const futureTask = makeMyTask({
      id: 'task-future',
      title: 'Plan sprint',
      dueDate: tomorrow.toISOString(),
    });
    const listSpy = vi
      .spyOn(tasksApi, 'listMy')
      .mockResolvedValue([todayTask, futureTask]);
    const recordSpy = vi
      .spyOn(aiApi, 'recordStaticPrompt')
      .mockResolvedValue(
        makeStaticRecordResponse({
          promptType: 'SHOW_TODAYS_TASKS',
          items: [
            {
              taskId: 'task-today',
              taskName: 'Submit report',
              projectName: 'Website Redesign',
              projectId: 'proj-1',
              boardId: 'board-1',
              organizationId: 'org-1',
              organizationName: 'Acme Org',
              workspaceType: 'ORGANIZATION',
              priority: 'High',
              status: 'TODO',
              dueDate: todayTask.dueDate,
            },
          ],
          total: 1,
          content: 'Found 1 task due today.',
        }),
      );

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: "Show today's tasks" }));

    expect(await screen.findByText('Submit report')).toBeTruthy();
    expect(screen.queryByText('Plan sprint')).toBeNull();
    expect(screen.getByText("Today's tasks")).toBeTruthy();
    expect(listSpy).toHaveBeenCalledWith('tok-1');

    const request = recordSpy.mock.calls[0][0];
    expect(request.promptType).toBe('SHOW_TODAYS_TASKS');
    expect(request.total).toBe(1);
    expect(request.items).toEqual([
      expect.objectContaining({
        taskId: 'task-today',
        taskName: 'Submit report',
      }),
    ]);
  });

  it('loads static projects from the dashboard and persists mapped project data', async () => {
    const dashboardSpy = vi
      .spyOn(tasksApi, 'dashboard')
      .mockResolvedValue({
        organizations: [],
        projects: [DASHBOARD_PROJECT],
        boards: [],
        tasks: [],
      } satisfies DashboardOverviewResponse);
    const recordSpy = vi
      .spyOn(aiApi, 'recordStaticPrompt')
      .mockResolvedValue(
        makeStaticRecordResponse({
          promptType: 'SHOW_MY_PROJECTS',
          items: [
            {
              projectId: 'proj-1',
              projectName: 'Website Redesign',
              organizationId: 'org-1',
              organizationName: 'Acme Org',
              workspaceType: 'ORGANIZATION',
              description: 'Rebuild the marketing site.',
              status: 'Active',
              priority: 'High',
              dueDate: null,
              boardCount: 2,
              taskCount: 5,
            },
          ],
          total: 1,
          content: 'Found 1 project.',
        }),
      );

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Show my projects' }));

    expect(await screen.findByText('Found 1 project.')).toBeTruthy();
    expect(screen.getByText('Website Redesign')).toBeTruthy();
    expect(screen.getByText('Projects')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Open Website Redesign project' }).getAttribute('href'),
    ).toBe('/organizations/org-1/projects/proj-1');

    expect(dashboardSpy).toHaveBeenCalledWith('tok-1');
    expect(recordSpy).toHaveBeenCalledWith(
      {
        promptType: 'SHOW_MY_PROJECTS',
        items: [
          {
            projectId: 'proj-1',
            projectName: 'Website Redesign',
            organizationId: 'org-1',
            organizationName: 'Acme Org',
            workspaceType: 'ORGANIZATION',
            description: 'Rebuild the marketing site.',
            status: 'Active',
            priority: 'High',
            dueDate: null,
            boardCount: 2,
            taskCount: 5,
          },
        ],
        total: 1,
      },
      'tok-1',
    );
  });

  it('loads task summary stats from the dashboard and persists them', async () => {
    const dashboardSpy = vi
      .spyOn(tasksApi, 'dashboard')
      .mockResolvedValue({
        organizations: [],
        projects: [],
        boards: [],
        tasks: [],
        taskStats: {
          total: 7,
          completed: 3,
          overdue: 1,
          dueSoon: 2,
          orgTotal: 5,
          orgCompleted: 2,
          personalTotal: 2,
          personalCompleted: 1,
        },
      } satisfies DashboardOverviewResponse);
    const recordSpy = vi
      .spyOn(aiApi, 'recordStaticPrompt')
      .mockResolvedValue(
        makeStaticRecordResponse({
          promptType: 'SHOW_TASK_SUMMARY',
          summary: { total: 7, completed: 3, overdue: 1, dueSoon: 2 },
          total: 7,
          content:
            'Task summary: 7 total, 3 completed, 1 overdue, and 2 due soon.',
        }),
      );

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Show task summary' }));

    expect(
      await screen.findByText(
        'Task summary: 7 total, 3 completed, 1 overdue, and 2 due soon.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Task summary')).toBeTruthy();
    expect(screen.getByText('Total')).toBeTruthy();
    expect(screen.getByText('Completed')).toBeTruthy();
    expect(screen.getByText('Overdue')).toBeTruthy();
    expect(screen.getByText('Due soon')).toBeTruthy();
    expect(screen.getAllByText('7')).toHaveLength(2);
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();

    expect(dashboardSpy).toHaveBeenCalledWith('tok-1');
    expect(recordSpy).toHaveBeenCalledWith(
      {
        promptType: 'SHOW_TASK_SUMMARY',
        summary: { total: 7, completed: 3, overdue: 1, dueSoon: 2 },
        total: 7,
      },
      'tok-1',
    );
  });

  it('continues normal LLM chat in the same thread after a static prompt', async () => {
    vi.spyOn(tasksApi, 'listMy').mockResolvedValue([MY_TASK]);
    vi.spyOn(aiApi, 'recordStaticPrompt').mockResolvedValue(
      makeStaticRecordResponse({
        promptType: 'SHOW_MY_TASKS',
        items: [TODO_TASK as unknown as Record<string, unknown>],
        total: 1,
      }),
    );
    const querySpy = vi.spyOn(aiApi, 'query').mockResolvedValue({
      threadId: 'thread-static-1',
      aiResponse: 'Fix login bug has the highest priority.',
      awaitingClarification: false,
      result: [],
      shouldContinue: 'CONTEXT_QUERY',
    } satisfies AiQueryResponse);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Show my tasks' }));
    expect(await screen.findByText('Fix login bug')).toBeTruthy();

    const input = screen.getByLabelText('Message the AI assistant');
    fireEvent.change(input, {
      target: { value: 'Which task has the highest priority?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(
      await screen.findByText('Fix login bug has the highest priority.'),
    ).toBeTruthy();
    expect(querySpy).toHaveBeenCalledWith(
      {
        message: 'Which task has the highest priority?',
        threadId: 'thread-static-1',
      },
      'tok-1',
    );
  });

  it('loads persisted static results from conversation history', async () => {
    const history: AiMessagesResponse = {
      threadId: 'thread-static-history',
      data: [
        {
          id: 'u-static',
          role: 'USER',
          content: 'Show my tasks',
          createdAt: '2026-12-23T09:59:00.000Z',
        },
        {
          id: 'a-static',
          role: 'ASSISTANT',
          content: 'Found 1 task.',
          createdAt: '2026-12-23T09:59:01.000Z',
          staticResponse: {
            source: 'STATIC_API',
            promptType: 'SHOW_MY_TASKS',
            endpoint: 'GET /tasks/my',
            items: [TODO_TASK as unknown as Record<string, unknown>],
            total: 1,
          },
        },
      ],
      nextCursor: null,
      hasMore: false,
    };
    vi.spyOn(aiApi, 'getMessages').mockResolvedValue(history);

    renderPage('/ai/thread-static-history');

    expect(await screen.findByText('Found 1 task.')).toBeTruthy();
    expect(screen.getByText('Fix login bug')).toBeTruthy();
    expect(screen.getByText('High')).toBeTruthy();
    expect(
      within(screen.getByRole('log', { name: 'Conversation' })).getByText(
        'Show my tasks',
      ),
    ).toBeTruthy();
  });

  it('handles clarification interrupt and resumes using the same threadId', async () => {
    const querySpy = vi
      .spyOn(aiApi, 'query')
      .mockResolvedValueOnce({
        threadId: 'thread-clarify',
        aiResponse: 'Which workspace should I search?',
        awaitingClarification: true,
        result: [],
      } satisfies AiQueryResponse)
      .mockResolvedValueOnce({
        threadId: 'thread-clarify',
        aiResponse: 'Found 1 matching tasks.',
        awaitingClarification: false,
        result: [TODO_TASK],
      } satisfies AiQueryResponse);

    renderPage();

    const input = screen.getByLabelText('Message the AI assistant');
    fireEvent.change(input, { target: { value: 'Show my tasks' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('Which workspace should I search?')).toBeTruthy();
    expect(screen.getByText('Clarification needed')).toBeTruthy();
    expect(screen.getByText(/need a bit more detail/i)).toBeTruthy();

    fireEvent.change(input, { target: { value: 'In my organization' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('Found 1 matching tasks.')).toBeTruthy();
    expect(screen.queryByText(/need a bit more detail/i)).toBeNull();

    expect(querySpy).toHaveBeenNthCalledWith(1, { message: 'Show my tasks' }, 'tok-1');
    expect(querySpy).toHaveBeenNthCalledWith(
      2,
      { message: 'In my organization', threadId: 'thread-clarify' },
      'tok-1',
    );
  });

  it('loads backend history with persisted task metadata and allows continuing the conversation', async () => {
    const history: AiMessagesResponse = {
      threadId: 'thread-existing',
      data: [
        {
          id: 'm1',
          role: 'USER',
          content: 'Show my TODO tasks',
          createdAt: '2026-12-23T09:59:00.000Z',
        },
        {
          id: 'm2',
          role: 'ASSISTANT',
          content: 'Found 1 matching tasks.',
          createdAt: '2026-12-23T09:59:01.000Z',
          result: [TODO_TASK],
          awaitingClarification: false,
        },
      ],
      nextCursor: null,
      hasMore: false,
    };
    const querySpy = vi.spyOn(aiApi, 'query').mockResolvedValue({
      threadId: 'thread-existing',
      aiResponse: 'Continued response.',
      awaitingClarification: false,
      result: [TODO_TASK],
    } satisfies AiQueryResponse);
    const historySpy = vi.spyOn(aiApi, 'getMessages').mockResolvedValue(history);

    renderPage('/ai/thread-existing');

    expect(await screen.findByText('Found 1 matching tasks.')).toBeTruthy();
    expect(screen.getByText('Fix login bug')).toBeTruthy();
    expect(screen.getByText('Show my TODO tasks')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'End chat' })).toBeNull();
    expect(historySpy).toHaveBeenCalledWith('thread-existing', { limit: 20 }, 'tok-1');

    const input = screen.getByLabelText('Message the AI assistant');
    fireEvent.change(input, { target: { value: 'Show overdue tasks' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('Continued response.')).toBeTruthy();
    expect(querySpy).toHaveBeenCalledWith(
      { message: 'Show overdue tasks', threadId: 'thread-existing' },
      'tok-1',
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'New chat' })[0]);

    expect(screen.getByText('How can I help with your tasks?')).toBeTruthy();
    expect(useAiStore.getState().threadId).toBeNull();
    expect(screen.getByTestId('location').textContent).toBe('/ai');
  });

  it('shows recent chats, opens and continues a chat, switches chats, and paginates', async () => {
    const now = new Date();
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12, 0, 0);
    const twoDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 12, 0, 0);
    const projectHistory: AiMessagesResponse = {
      threadId: 'thread-project',
      data: [
        {
          id: 'p1',
          role: 'USER',
          content: 'What changed in Project Update?',
          createdAt: yesterday.toISOString(),
        },
        {
          id: 'p2',
          role: 'ASSISTANT',
          content: 'Two payment tasks were completed.',
          createdAt: yesterday.toISOString(),
        },
      ],
      nextCursor: null,
      hasMore: false,
    };
    const activeHistory: AiMessagesResponse = {
      threadId: 'thread-active',
      data: [
        {
          id: 'a1',
          role: 'USER',
          content: 'Show overdue tasks',
          createdAt: now.toISOString(),
        },
        {
          id: 'a2',
          role: 'ASSISTANT',
          content: 'You have 2 overdue tasks.',
          createdAt: now.toISOString(),
        },
      ],
      nextCursor: null,
      hasMore: false,
    };
    const firstPage: AiConversationsResponse = {
      data: [
        {
          threadId: 'thread-active',
          title: 'Overdue tasks',
          preview: 'You have 2 overdue tasks.',
          lastActiveAt: now.toISOString(),
          createdAt: now.toISOString(),
        },
        {
          threadId: 'thread-project',
          title: 'Project Update',
          preview: 'Two payment tasks were completed.',
          lastActiveAt: yesterday.toISOString(),
          createdAt: yesterday.toISOString(),
        },
        {
          threadId: 'thread-older',
          title: 'Sprint Planning',
          preview: 'Planned the next sprint.',
          lastActiveAt: twoDaysAgo.toISOString(),
          createdAt: twoDaysAgo.toISOString(),
        },
      ],
      nextCursor: 'cursor-1',
      hasMore: true,
    };
    const secondPage: AiConversationsResponse = {
      data: [
        {
          threadId: 'thread-oldest',
          title: 'Old roadmap chat',
          preview: 'Reviewed the roadmap.',
          lastActiveAt: twoDaysAgo.toISOString(),
          createdAt: twoDaysAgo.toISOString(),
        },
      ],
      nextCursor: null,
      hasMore: false,
    };

    conversationsSpy.mockImplementation(async (query) => {
      if (query?.cursor === 'cursor-1') return secondPage;
      return firstPage;
    });
    const historySpy = vi
      .spyOn(aiApi, 'getMessages')
      .mockImplementation(async (threadId) =>
        threadId === 'thread-project' ? projectHistory : activeHistory,
      );

    renderPage();

    const getRecent = () => screen.getByRole('complementary', { name: 'Recent chats' });

    await waitFor(() => {
      expect(within(getRecent()).getByText('3 chats')).toBeTruthy();
    });

    expect(within(getRecent()).getByText('Overdue tasks')).toBeTruthy();
    expect(within(getRecent()).getByText('Project Update')).toBeTruthy();
    expect(within(getRecent()).getByText('Active · Today')).toBeTruthy();
    expect(within(getRecent()).getByText('Active · Yesterday')).toBeTruthy();
    expect(within(getRecent()).queryByText('Ended')).toBeNull();

    const projectRow = within(getRecent()).getByText('Project Update').closest('button');
    expect(projectRow).toBeTruthy();

    fireEvent.click(projectRow as HTMLElement);

    expect(await screen.findByLabelText('Message the AI assistant')).toBeTruthy();
    expect(
      within(screen.getByRole('log', { name: 'Conversation' })).getByText(
        'Two payment tasks were completed.',
      ),
    ).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe('/ai/thread-project');
    });
    expect(historySpy).toHaveBeenCalledWith('thread-project', { limit: 20 }, 'tok-1');

    fireEvent.click(
      within(getRecent()).getByText('Overdue tasks').closest('button') as HTMLElement,
    );

    expect(await screen.findByLabelText('Message the AI assistant')).toBeTruthy();
    expect(
      within(screen.getByRole('log', { name: 'Conversation' })).getByText(
        'You have 2 overdue tasks.',
      ),
    ).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/ai/thread-active');

    await waitFor(() => {
      expect(within(getRecent()).getByText('3 chats')).toBeTruthy();
    });
    const recent = getRecent();
    fireEvent.click(within(recent).getByRole('button', { name: 'Next' }));
    expect(await within(recent).findByText('Old roadmap chat')).toBeTruthy();
    expect(within(recent).queryByText('Project Update')).toBeNull();
    expect(within(recent).getByText('Page 2')).toBeTruthy();
    expect(conversationsSpy).toHaveBeenCalledWith(
      { cursor: 'cursor-1', limit: 10 },
      'tok-1',
    );

    fireEvent.click(within(recent).getByRole('button', { name: 'Previous' }));
    expect(await within(recent).findByText('Project Update')).toBeTruthy();
    expect(within(recent).queryByText('Old roadmap chat')).toBeNull();
    expect(within(recent).getByText('Page 1')).toBeTruthy();
    expect(conversationsSpy).toHaveBeenCalledWith(
      { cursor: null, limit: 10 },
      'tok-1',
    );

    fireEvent.click(within(recent).getByRole('button', { name: 'New chat' }));

    expect(screen.getByText('How can I help with your tasks?')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/ai');
    expect(within(recent).getByText('Overdue tasks')).toBeTruthy();
  });

  it('confirms chat deletion and clears the active conversation', async () => {
    const timestamp = new Date().toISOString();
    conversationsSpy.mockResolvedValue({
      data: [
        {
          threadId: 'thread-delete',
          title: 'Chat to delete',
          preview: 'Conversation preview',
          lastActiveAt: timestamp,
          createdAt: timestamp,
        },
      ],
      nextCursor: null,
      hasMore: false,
    });
    vi.spyOn(aiApi, 'getMessages').mockResolvedValue({
      threadId: 'thread-delete',
      data: [
        {
          id: 'message-delete',
          role: 'USER',
          content: 'Conversation preview',
          createdAt: timestamp,
        },
      ],
      nextCursor: null,
      hasMore: false,
    });
    const deleteSpy = vi
      .spyOn(aiApi, 'deleteConversation')
      .mockResolvedValue({
        message: 'Conversation deleted',
        threadId: 'thread-delete',
      });
    const nativeConfirmSpy = vi.spyOn(window, 'confirm');
    renderPage('/ai/thread-delete');

    const recent = screen.getByRole('complementary', { name: 'Recent chats' });
    const deleteButton = await within(recent).findByRole('button', {
      name: 'Delete chat: Chat to delete',
    });

    fireEvent.click(deleteButton);
    const cancelDialog = await screen.findByRole('alertdialog', {
      name: 'Delete conversation?',
    });
    fireEvent.click(within(cancelDialog).getByRole('button', { name: 'Cancel' }));
    expect(nativeConfirmSpy).not.toHaveBeenCalled();
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(within(recent).getByText('Chat to delete')).toBeTruthy();

    fireEvent.click(deleteButton);
    const confirmDialog = await screen.findByRole('alertdialog', {
      name: 'Delete conversation?',
    });
    fireEvent.click(
      within(confirmDialog).getByRole('button', { name: 'Delete chat' }),
    );

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('thread-delete', 'tok-1');
      expect(screen.getByTestId('location').textContent).toBe('/ai');
    });
    expect(within(recent).queryByText('Chat to delete')).toBeNull();
    expect(useAiStore.getState().threadId).toBeNull();
    expect(useAiStore.getState().messages).toEqual([]);
  });
});
