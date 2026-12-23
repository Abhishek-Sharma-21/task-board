import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { aiApi } from '../api/ai.api';
import { useAiStore } from '../store/ai.store';
import type {
  AiConversationsResponse,
  AiMessagesResponse,
  AiQueryResponse,
  AiTaskResult,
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
  let conversationsSpy: ReturnType<typeof vi.spyOn>;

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

  it('sends a suggested prompt, renders task result cards, and links to the board', async () => {
    const querySpy = vi.spyOn(aiApi, 'query').mockResolvedValue({
      threadId: 'thread-1',
      aiResponse: 'Found 1 matching tasks.',
      awaitingClarification: false,
      result: [TODO_TASK],
    } satisfies AiQueryResponse);

    renderPage();

    expect(screen.getByText('How can I help with your tasks?')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show all my TODO tasks' }));

    expect(await screen.findByText('Found 1 matching tasks.')).toBeTruthy();
    expect(screen.getByText('Fix login bug')).toBeTruthy();
    expect(screen.getByText('High')).toBeTruthy();
    expect(screen.getByText('To Do')).toBeTruthy();
    expect(screen.getByText('Website Redesign')).toBeTruthy();
    expect(screen.getByText('Acme Org')).toBeTruthy();

    const boardLink = screen.getByRole('link', { name: 'Open Fix login bug in board' });
    expect(boardLink.getAttribute('href')).toBe(
      '/organizations/org-1/projects/proj-1/board?boardId=board-1',
    );

    expect(querySpy).toHaveBeenCalledWith(
      { message: 'Show all my TODO tasks' },
      'tok-1',
    );
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe('/ai/thread-1');
    });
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

  it('loads backend history with persisted task metadata and shows read-only ended state', async () => {
    const history: AiMessagesResponse = {
      threadId: 'thread-ended',
      endedAt: '2026-12-23T10:00:00.000Z',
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
    const historySpy = vi.spyOn(aiApi, 'getMessages').mockResolvedValue(history);

    renderPage('/ai/thread-ended');

    expect(await screen.findByText(/This conversation ended on/i)).toBeTruthy();
    expect(screen.getByText('Fix login bug')).toBeTruthy();
    expect(screen.getByText('Show my TODO tasks')).toBeTruthy();
    expect(screen.queryByLabelText('Message the AI assistant')).toBeNull();
    expect(historySpy).toHaveBeenCalledWith(
      'thread-ended',
      { limit: 20 },
      'tok-1',
    );

    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));

    expect(screen.getByText('How can I help with your tasks?')).toBeTruthy();
    expect(useAiStore.getState().threadId).toBeNull();
    expect(useAiStore.getState().endedAt).toBeNull();
    expect(screen.getByTestId('location').textContent).toBe('/ai');
  });

  it('shows recent chats, opens an ended chat read-only, switches chats, and loads more', async () => {
    const now = new Date();
    const yesterday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      12,
      0,
      0,
    );
    const twoDaysAgo = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 2,
      12,
      0,
      0,
    );
    const endedHistory: AiMessagesResponse = {
      threadId: 'thread-ended',
      endedAt: yesterday.toISOString(),
      data: [
        {
          id: 'e1',
          role: 'USER',
          content: 'What changed in Project Update?',
          createdAt: yesterday.toISOString(),
        },
        {
          id: 'e2',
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
      endedAt: null,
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
          endedAt: null,
          createdAt: now.toISOString(),
        },
        {
          threadId: 'thread-ended',
          title: 'Project Update',
          preview: 'Two payment tasks were completed.',
          lastActiveAt: yesterday.toISOString(),
          endedAt: yesterday.toISOString(),
          createdAt: yesterday.toISOString(),
        },
        {
          threadId: 'thread-older',
          title: 'Sprint Planning',
          preview: 'Planned the next sprint.',
          lastActiveAt: twoDaysAgo.toISOString(),
          endedAt: twoDaysAgo.toISOString(),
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
          endedAt: twoDaysAgo.toISOString(),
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
        threadId === 'thread-ended' ? endedHistory : activeHistory,
      );

    renderPage();

    const getRecent = () =>
      screen.getByRole('complementary', { name: 'Recent chats' });

    await waitFor(() => {
      expect(within(getRecent()).getByText('3 chats')).toBeTruthy();
    });

    expect(within(getRecent()).getByText('Overdue tasks')).toBeTruthy();
    expect(within(getRecent()).getByText('Project Update')).toBeTruthy();
    expect(within(getRecent()).getByText('Active · Today')).toBeTruthy();
    expect(within(getRecent()).getByText('Yesterday · Read only')).toBeTruthy();

    const endedRow = within(getRecent()).getByText('Project Update').closest('button');
    expect(endedRow).toBeTruthy();
    expect(within(endedRow as HTMLElement).getByText('Ended')).toBeTruthy();

    fireEvent.click(endedRow as HTMLElement);

    expect(await screen.findByText(/This conversation ended on/i)).toBeTruthy();
    expect(
      within(screen.getByRole('log', { name: 'Conversation' })).getByText(
        'Two payment tasks were completed.',
      ),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Message the AI assistant')).toBeNull();
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe(
        '/ai/thread-ended',
      );
    });
    expect(historySpy).toHaveBeenCalledWith(
      'thread-ended',
      { limit: 20 },
      'tok-1',
    );

    fireEvent.click(
      within(getRecent()).getByText('Overdue tasks').closest('button') as HTMLElement,
    );

    expect(await screen.findByLabelText('Message the AI assistant')).toBeTruthy();
    expect(
      within(screen.getByRole('log', { name: 'Conversation' })).getByText(
        'You have 2 overdue tasks.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/This conversation ended on/i)).toBeNull();
    expect(screen.getByTestId('location').textContent).toBe('/ai/thread-active');

    await waitFor(() => {
      expect(within(getRecent()).getByText('3 chats')).toBeTruthy();
    });
    const loadMoreButton = within(getRecent()).getByRole('button', {
      name: 'Load more',
    });
    fireEvent.click(loadMoreButton);
    expect(await within(getRecent()).findByText('Old roadmap chat')).toBeTruthy();
    expect(conversationsSpy).toHaveBeenCalledWith(
      { cursor: 'cursor-1', limit: 20 },
      'tok-1',
    );

    fireEvent.click(
      within(getRecent()).getByRole('button', { name: 'New chat' }),
    );

    expect(screen.getByText('How can I help with your tasks?')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/ai');
    expect(within(getRecent()).getByText('Overdue tasks')).toBeTruthy();
  });
});
