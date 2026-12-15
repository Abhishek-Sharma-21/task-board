import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { useBoardStore } from '../../boards/store/boards.store';
import { useTaskStore } from '../../tasks/store/tasks.store';
import { projectChatApi, projectFilesApi } from '../api/project-chat.api';
import { ProjectDetailsPage } from '../pages/ProjectDetailsPage';

const ablySubscribeMock = vi.fn().mockResolvedValue(undefined);
const ablyUnsubscribeMock = vi.fn().mockResolvedValue(undefined);
const ablyCloseMock = vi.fn();
const ablyGetChannelMock = vi.fn(() => ({
  subscribe: ablySubscribeMock,
  unsubscribe: ablyUnsubscribeMock,
}));

vi.mock('@ably/pubsub-device', () => ({
  createClient: vi.fn().mockImplementation(() => ({
    connection: {
      on: vi.fn((event: string, cb: () => void) => {
        if (event === 'connected') cb();
      }),
    },
    channels: {
      get: ablyGetChannelMock,
    },
    close: ablyCloseMock,
  })),
}));

vi.mock('../api/project.api', () => ({
  projectApi: {
    getById: vi.fn().mockResolvedValue({
      id: 'proj-1',
      organizationId: 'org-1',
      name: 'Alpha Project',
      description: 'Chat & Files test',
      coverImageUrl: null,
      status: 'Active',
      priority: 'Medium',
      startDate: null,
      dueDate: null,
      createdById: 'user-1',
      archivedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }),
  },
  projectMembersApi: {
    list: vi.fn().mockResolvedValue({ data: [], pagination: { total: 0, page: 1, limit: 100, totalPages: 0 } }),
  },
}));

vi.mock('../../organizations/api/organization.api', () => ({
  organizationApi: {
    getById: vi.fn().mockResolvedValue({
      id: 'org-1',
      name: 'Acme',
      description: null,
      role: 'Owner',
      createdAt: '2026-01-01T00:00:00.000Z',
    }),
  },
}));

vi.mock('../api/project-chat.api', () => ({
  projectChatApi: {
    listMessages: vi.fn(),
    sendMessage: vi.fn(),
    createRealtimeToken: vi.fn(),
  },
  projectFilesApi: {
    list: vi.fn(),
    upload: vi.fn(),
    downloadBlob: vi.fn(),
    remove: vi.fn(),
  },
}));

describe('ProjectDetailsPage Chat & Files tabs', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();

    useAuthStore.setState({
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        platformRole: 'USER',
      },
      accessToken: 'test-token',
    });

    useBoardStore.setState({
      activeProjectId: 'proj-1',
      boards: [],
      currentBoard: null,
      loading: false,
      error: null,
      fetchBoards: vi.fn().mockResolvedValue(undefined),
    });

    useTaskStore.setState({
      tasks: [],
      labels: [],
      loading: false,
      error: null,
      fetchTasks: vi.fn().mockResolvedValue(undefined),
      fetchLabels: vi.fn().mockResolvedValue(undefined),
    });

    vi.mocked(projectChatApi.listMessages).mockResolvedValue({
      data: [
        {
          id: 'msg-1',
          projectId: 'proj-1',
          body: 'Initial kickoff note',
          createdAt: '2026-12-14T10:00:00.000Z',
          sender: { id: 'user-2', name: 'Bob', email: 'bob@example.com' },
          attachments: [],
        },
      ],
      pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
    });
    vi.mocked(projectChatApi.createRealtimeToken).mockResolvedValue({
      configured: true,
      clientId: 'user-1',
      channelName: 'project:proj-1:chat',
      tokenRequest: { keyName: 'demo' },
    });
    vi.mocked(projectChatApi.sendMessage).mockResolvedValue({
      id: 'msg-2',
      projectId: 'proj-1',
      body: 'Uploaded design doc',
      createdAt: '2026-12-14T10:05:00.000Z',
      sender: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
      attachments: [
        {
          id: 'file-1',
          projectId: 'proj-1',
          messageId: 'msg-2',
          originalName: 'design.png',
          mimeType: 'image/png',
          sizeBytes: 2048,
          createdAt: '2026-12-14T10:05:00.000Z',
          uploadedBy: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
        },
      ],
    });
    vi.mocked(projectFilesApi.upload).mockResolvedValue({
      id: 'file-1',
      projectId: 'proj-1',
      messageId: null,
      originalName: 'design.png',
      mimeType: 'image/png',
      sizeBytes: 2048,
      createdAt: '2026-12-14T10:05:00.000Z',
      uploadedBy: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
    });
    vi.mocked(projectFilesApi.list).mockResolvedValue({
      data: [
        {
          id: 'file-1',
          projectId: 'proj-1',
          messageId: 'msg-2',
          originalName: 'design.png',
          mimeType: 'image/png',
          sizeBytes: 2048,
          createdAt: '2026-12-14T10:05:00.000Z',
          uploadedBy: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
        },
      ],
      pagination: { total: 1, page: 1, limit: 10, totalPages: 1 },
    });
    vi.mocked(projectFilesApi.remove).mockResolvedValue({ message: 'File deleted', id: 'file-1' });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders Chat and Files tabs next to My Tasks, Settings, and Members and supports Ably chat + file uploads', async () => {
    render(
      <MemoryRouter initialEntries={['/organizations/org-1/projects/proj-1']}>
        <Routes>
          <Route
            path="/organizations/:organizationId/projects/:projectId"
            element={<ProjectDetailsPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Chat' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Files' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'My Tasks' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Members' })).toBeTruthy();
    });

    // Open Chat tab
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await waitFor(() => {
      expect(screen.getByText('Initial kickoff note')).toBeTruthy();
      expect(screen.getByText('Live (Ably)')).toBeTruthy();
    });
    expect(ablyGetChannelMock).toHaveBeenCalledWith('project:proj-1:chat');

    // File attach is currently disabled because the upload flow is not functional.
    expect(
      (screen.getByRole('button', { name: 'Attach files to chat' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    const chatContainer = screen.getByPlaceholderText(/Write a message to your project team/i);
    fireEvent.change(chatContainer, { target: { value: 'Uploaded design doc' } });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new File(['png-bytes'], 'design.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    fireEvent.click(screen.getByRole('button', { name: /Send/i }));

    await waitFor(() => {
      expect(projectFilesApi.upload).toHaveBeenCalledWith('proj-1', mockFile, 'test-token');
      expect(projectChatApi.sendMessage).toHaveBeenCalledWith(
        'proj-1',
        { body: 'Uploaded design doc', fileIds: ['file-1'] },
        'test-token',
      );
      expect(screen.getByText('Uploaded design doc')).toBeTruthy();
    });

    // Open Files tab
    fireEvent.click(screen.getByRole('button', { name: 'Files' }));

    await waitFor(() => {
      expect(screen.getByText('Project Files (1)')).toBeTruthy();
      expect(screen.getByText('design.png')).toBeTruthy();
      expect(screen.getByText('Shared in Chat')).toBeTruthy();
    });
  });
});
