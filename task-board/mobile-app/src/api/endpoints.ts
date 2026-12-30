import { apiClient } from './client';
import type {
  AuthUser,
  AiQueryInput,
  AiQueryResponse,
  AiConversationSummary,
  AiMessage,
  AiRecordStaticPromptResponse,
  AiStaticPromptType,
  BoardWithColumns,
  ChatMessage,
  DashboardOverviewResponse,
  MySpaceResponse,
  NotificationCategory,
  NotificationItem,
  NotificationPausePreset,
  OrganizationMemberItem,
  OrganizationNotificationSettings,
  PersonalNotificationPreferences,
  ProjectItem,
  UpdatePersonalPreferencesInput,
  UpdateOrganizationNotificationSettingsInput,
  ProjectMemberItem,
  ProjectStatus,
  TaskItem,
  TaskMemberSummary,
  TaskPriority,
  WorkspaceSummary,
} from '../types/models';

export const authApi = {
  login(email: string, password: string) {
    return apiClient.post<
      | { accessToken: string; refreshToken?: string; user: AuthUser }
      | { requiresEmailVerification: true; message: string; email: string }
    >('/auth/login', { email, password });
  },

  register(name: string, email: string, password: string) {
    return apiClient.post<{ message: string; email: string }>('/auth/register', {
      name,
      email,
      password,
    });
  },

  verifyEmail(email: string, otp: string) {
    return apiClient.post<{ message: string }>('/auth/verify-email', { email, otp });
  },

  resendVerification(email: string) {
    return apiClient.post<{ message: string }>('/auth/resend-verification', { email });
  },

  requestPasswordReset(email: string) {
    return apiClient.post<{ message: string }>('/auth/forgot-password', { email });
  },

  verifyResetOtp(email: string, otp: string) {
    return apiClient.post<{ message: string; resetToken: string; expiresAt: string }>(
      '/auth/verify-reset-otp',
      { email, otp },
    );
  },

  resetPassword(resetToken: string, newPassword: string) {
    return apiClient.post<{ message: string }>('/auth/reset-password', {
      resetToken,
      newPassword,
    });
  },

  refresh(refreshToken?: string) {
    return apiClient.post<{ accessToken: string; refreshToken?: string }>(
      '/auth/refresh',
      refreshToken ? { refreshToken } : undefined,
    );
  },

  me() {
    return apiClient.get<{ user: AuthUser }>('/auth/me');
  },

  logout(refreshToken?: string) {
    return apiClient.post<{ message: string }>(
      '/auth/logout',
      refreshToken ? { refreshToken } : undefined,
    );
  },
};

export const aiApi = {
  query(input: AiQueryInput) {
    return apiClient.post<AiQueryResponse>('/ai/query', input);
  },
  recordStaticPrompt(input: {
    threadId?: string;
    promptType: AiStaticPromptType;
    items?: Record<string, unknown>[];
    summary?: Record<string, number>;
    total?: number;
  }) {
    return apiClient.post<AiRecordStaticPromptResponse>('/ai/static', input);
  },
  getConversations(limit = 30, cursor?: string | null) {
    const query = new URLSearchParams({ limit: String(limit) });
    if (cursor) query.set('cursor', cursor);
    return apiClient.get<{ data: AiConversationSummary[]; nextCursor: string | null; hasMore: boolean }>(
      `/ai/conversations?${query.toString()}`,
    );
  },
  getMessages(threadId: string, limit = 50) {
    return apiClient.get<{ threadId: string; data: AiMessage[]; nextCursor: string | null; hasMore: boolean }>(
      `/ai/conversations/${encodeURIComponent(threadId)}/messages?limit=${limit}`,
    );
  },
  deleteConversation(threadId: string) {
    return apiClient.delete<{ message: string; threadId: string }>(
      `/ai/conversations/${encodeURIComponent(threadId)}`,
    );
  },
};

export const workspaceApi = {
  listWorkspaces() {
    return apiClient.get<{
      personal: WorkspaceSummary | null;
      organizations: Array<{
        id: string;
        role: 'Owner' | 'Admin' | 'Member';
        joinedAt: string;
        organization: WorkspaceSummary;
      }>;
    }>('/organizations/workspaces');
  },

  createOrganization(name: string, description?: string) {
    return apiClient.post<WorkspaceSummary>('/organizations', {
      name,
      description,
    });
  },

  updateOrganization(organizationId: string, payload: { name?: string; description?: string }) {
    return apiClient.patch<WorkspaceSummary>(
      `/organizations/${organizationId}`,
      payload,
    );
  },

  deleteOrganization(organizationId: string) {
    return apiClient.delete<{ message: string }>(`/organizations/${organizationId}`);
  },

  listOrgMembers(organizationId: string) {
    return apiClient.get<{ data: OrganizationMemberItem[] }>(
      `/organizations/${organizationId}/members?page=1&limit=100&sortOrder=ASC`,
    );
  },

  inviteMember(organizationId: string, email: string) {
    return apiClient.post<{ message: string; invitationId: string }>(
      `/organizations/${organizationId}/invitations`,
      { email },
    );
  },

  invitePersonalMember(email: string) {
    return apiClient.post<{ message: string; invitationId: string }>(
      `/projects/personal/invitations`,
      { email },
    );
  },
};

export const projectsApi = {
  list(organizationId: string, params?: { page?: number; limit?: number; status?: ProjectStatus; search?: string }) {
    const qs = new URLSearchParams();
    qs.set('page', String(params?.page ?? 1));
    qs.set('limit', String(params?.limit ?? 50));
    if (params?.status) qs.set('status', params.status);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    return apiClient.get<{ data: ProjectItem[]; pagination: { total: number; page: number; totalPages: number } }>(
      `/organizations/${organizationId}/projects?${qs.toString()}`,
    );
  },

  create(
    organizationId: string,
    input: {
      name: string;
      status?: ProjectStatus;
      description?: string;
      priority?: TaskPriority;
    },
  ) {
    return apiClient.post<ProjectItem>(`/organizations/${organizationId}/projects`, input);
  },

  getWorkspace(projectId: string) {
    return apiClient.get<{
      project: ProjectItem;
      boards: BoardWithColumns[];
      selectedBoardId: string | null;
      tasks: TaskItem[];
      members: ProjectMemberItem[];
    }>(`/projects/${projectId}/workspace`);
  },

  listMembers(projectId: string) {
    return apiClient.get<{ data: ProjectMemberItem[] }>(
      `/projects/${projectId}/members?page=1&limit=100`,
    );
  },

  addMember(projectId: string, payload: { userId?: string; email?: string }) {
    return apiClient.post<ProjectMemberItem>(`/projects/${projectId}/members`, payload);
  },

  listPersonalCollaborators(search?: string) {
    const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return apiClient.get<{ data: TaskMemberSummary[] }>(`/projects/personal-collaborators${qs}`);
  },

  update(
    projectId: string,
    payload: { name?: string; description?: string | null; status?: ProjectStatus },
  ) {
    return apiClient.patch<ProjectItem>(`/projects/${projectId}`, payload);
  },
};

export const tasksApi = {
  mySpace() {
    return apiClient.get<MySpaceResponse>('/tasks/my-space');
  },

  dashboard(filter?: { organizationId?: string; workspaceType?: 'PERSONAL' | 'ORGANIZATION' }) {
    const qs = new URLSearchParams();
    if (filter?.organizationId) qs.set('organizationId', filter.organizationId);
    if (filter?.workspaceType) qs.set('workspaceType', filter.workspaceType);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiClient.get<DashboardOverviewResponse>(`/tasks/dashboard${suffix}`);
  },

  listMy(filter?: { organizationId?: string; workspaceType?: 'PERSONAL' | 'ORGANIZATION' }) {
    const qs = new URLSearchParams();
    if (filter?.organizationId) qs.set('organizationId', filter.organizationId);
    if (filter?.workspaceType) qs.set('workspaceType', filter.workspaceType);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiClient.get<TaskItem[]>(`/tasks/my${suffix}`);
  },

  create(
    projectId: string,
    boardId: string,
    input: {
      title: string;
      description?: string;
      boardColumnId: string;
      priority?: TaskPriority;
      startDate?: string;
      dueDate?: string;
      assigneeId?: string;
    },
  ) {
    return apiClient.post<TaskItem>(`/projects/${projectId}/boards/${boardId}/tasks`, input);
  },

  update(
    projectId: string,
    boardId: string,
    taskId: string,
    input: {
      title?: string;
      description?: string | null;
      boardColumnId?: string;
      priority?: TaskPriority;
      startDate?: string | null;
      dueDate?: string | null;
      estimateMinutes?: number | null;
    },
  ) {
    return apiClient.patch<TaskItem>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}`,
      input,
    );
  },

  remove(projectId: string, boardId: string, taskId: string) {
    return apiClient.delete<{ message: string; taskId: string }>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}`,
    );
  },

  move(projectId: string, boardId: string, taskId: string, boardColumnId: string) {
    return apiClient.patch<TaskItem>(`/projects/${projectId}/boards/${boardId}/tasks/${taskId}/move`, {
      boardColumnId,
    });
  },
};

export const chatApi = {
  listMessages(projectId: string, page = 1, limit = 50) {
    const qs = new URLSearchParams();
    qs.set('page', String(page));
    qs.set('limit', String(limit));
    return apiClient.get<{
      data: ChatMessage[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    }>(`/projects/${projectId}/chat/messages?${qs.toString()}`);
  },

  sendMessage(projectId: string, body: string) {
    return apiClient.post<ChatMessage>(`/projects/${projectId}/chat/messages`, { body });
  },

  editMessage(projectId: string, messageId: string, body: string) {
    return apiClient.patch<ChatMessage>(
      `/projects/${projectId}/chat/messages/${messageId}`,
      { body },
    );
  },

  deleteMessage(projectId: string, messageId: string) {
    return apiClient.delete<{
      id: string;
      projectId: string;
      hardDeleted: boolean;
      deletedAt?: string | null;
      message: ChatMessage | null;
    }>(`/projects/${projectId}/chat/messages/${messageId}`);
  },

  createRealtimeToken(projectId: string) {
    return apiClient.post<{
      configured: boolean;
      clientId: string;
      channelName?: string;
      tokenRequest?: unknown;
    }>(`/projects/${projectId}/chat/token`);
  },
};

export const notificationsApi = {
  createAblyToken() {
    return apiClient.post<{
      configured: boolean;
      clientId: string;
      tokenRequest?: unknown;
    }>('/notifications/ably-token');
  },

  list(page = 1, limit = 30) {
    return apiClient.get<{
      data: (NotificationItem & {
        projectId?: string | null;
        type?: string;
        actor?: { id: string; name: string; email?: string } | null;
      })[];
      unreadCount: number;
    }>(
      `/notifications?page=${page}&limit=${limit}`,
    );
  },

  markRead(id: string) {
    return apiClient.patch<NotificationItem>(`/notifications/${id}/read`);
  },

  markAllRead() {
    return apiClient.patch<{ updated: number }>('/notifications/read-all');
  },

  clearAll() {
    return apiClient.delete<{ deletedCount: number; unreadCount: number }>(
      '/notifications',
    );
  },

  getPreferences(organizationId?: string) {
    const qs = organizationId ? `?organizationId=${organizationId}` : '';
    return apiClient.get<PersonalNotificationPreferences>(`/notifications/preferences${qs}`);
  },

  updatePreferences(
    payload: UpdatePersonalPreferencesInput,
    organizationId?: string,
  ) {
    const qs = organizationId ? `?organizationId=${organizationId}` : '';
    return apiClient.put<PersonalNotificationPreferences>(`/notifications/preferences${qs}`, payload);
  },

  pause(preset: NotificationPausePreset, organizationId?: string, timezone?: string) {
    const qs = organizationId ? `?organizationId=${organizationId}` : '';
    return apiClient.post<PersonalNotificationPreferences>(
      `/notifications/preferences/pause${qs}`,
      { preset, timezone },
    );
  },

  getOrganizationSettings(organizationId: string) {
    return apiClient.get<OrganizationNotificationSettings>(
      `/organizations/${organizationId}/notification-settings`,
    );
  },

  updateOrganizationSettings(
    organizationId: string,
    payload: UpdateOrganizationNotificationSettingsInput,
  ) {
    return apiClient.put<OrganizationNotificationSettings>(
      `/organizations/${organizationId}/notification-settings`,
      payload,
    );
  },

  sendAnnouncement(
    organizationId: string,
    payload: { title: string; message: string; category?: NotificationCategory },
  ) {
    return apiClient.post<{ message: string }>(
      `/organizations/${organizationId}/announcements`,
      payload,
    );
  },
};
