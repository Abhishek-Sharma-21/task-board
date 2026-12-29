import { apiClient } from '../../../lib/api-client';
import type {
  Task,
  MyTaskItem,
  PaginatedMyTasksResponse,
  MySpaceQuery,
  MySpaceResponse,
  TaskScopeFilter,
  DashboardQuery,
  DashboardOverviewResponse,
  CreateTaskInput,
  UpdateTaskInput,
  MoveTaskInput,
  AssignTaskInput,
  TaskLabel,
  CreateTaskLabelInput,
  AssignTaskLabelsInput,
  AddTaskDependencyInput,
} from '../types/task.types';

function authHeaders(token: string | null | undefined): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

function buildQueryParams(record?: Record<string, unknown>): string {
  if (!record) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined || value === null || value === '') continue;
    if (typeof value === 'boolean') {
      if (value) params.set(key, 'true');
    } else {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const tasksApi = {
  // --- Cross-project tasks & dashboard ---

  listMy(
    token?: string | null,
    filter?: TaskScopeFilter,
    signal?: AbortSignal,
  ) {
    return apiClient.get<MyTaskItem[]>(
      `/tasks/my${buildQueryParams(filter as Record<string, unknown> | undefined)}`,
      {
        ...authHeaders(token),
        ...(signal ? { signal } : {}),
      },
    );
  },

  listMyPaged(token?: string | null, filter?: TaskScopeFilter) {
    return apiClient.get<PaginatedMyTasksResponse>(
      `/tasks/my${buildQueryParams({ ...filter, page: filter?.page ?? 1, limit: filter?.limit ?? 10 })}`,
      authHeaders(token),
    );
  },

  dashboard(
    token?: string | null,
    filter?: DashboardQuery,
    signal?: AbortSignal,
  ) {
    return apiClient.get<DashboardOverviewResponse>(
      `/tasks/dashboard${buildQueryParams(filter as Record<string, unknown> | undefined)}`,
      {
        ...authHeaders(token),
        ...(signal ? { signal } : {}),
      },
    );
  },

  mySpace(token?: string | null, query?: MySpaceQuery) {
    return apiClient.get<MySpaceResponse>(
      `/tasks/my-space${buildQueryParams(query as Record<string, unknown> | undefined)}`,
      authHeaders(token),
    );
  },

  // --- Task CRUD ---

  list(
    projectId: string,
    boardId: string,
    token?: string | null,
  ) {
    return apiClient.get<Task[]>(
      `/projects/${projectId}/boards/${boardId}/tasks`,
      authHeaders(token),
    );
  },

  getById(
    projectId: string,
    boardId: string,
    taskId: string,
    token?: string | null,
  ) {
    return apiClient.get<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}`,
      authHeaders(token),
    );
  },

  create(
    projectId: string,
    boardId: string,
    input: CreateTaskInput,
    token?: string | null,
  ) {
    return apiClient.post<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks`,
      input,
      authHeaders(token),
    );
  },

  update(
    projectId: string,
    boardId: string,
    taskId: string,
    input: UpdateTaskInput,
    token?: string | null,
  ) {
    return apiClient.patch<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}`,
      input,
      authHeaders(token),
    );
  },

  remove(
    projectId: string,
    boardId: string,
    taskId: string,
    token?: string | null,
  ) {
    return apiClient.delete<{ message: string; taskId: string }>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}`,
      authHeaders(token),
    );
  },

  // --- Move task ---

  move(
    projectId: string,
    boardId: string,
    taskId: string,
    input: MoveTaskInput,
    token?: string | null,
  ) {
    return apiClient.patch<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}/move`,
      input,
      authHeaders(token),
    );
  },

  // --- Assignees ---

  assign(
    projectId: string,
    boardId: string,
    taskId: string,
    input: AssignTaskInput,
    token?: string | null,
  ) {
    return apiClient.post<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}/assign`,
      input,
      authHeaders(token),
    );
  },

  unassign(
    projectId: string,
    boardId: string,
    taskId: string,
    userId: string,
    token?: string | null,
  ) {
    return apiClient.delete<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}/assign/${userId}`,
      authHeaders(token),
    );
  },

  // --- Labels (project-level) ---

  listLabels(
    projectId: string,
    boardId: string,
    token?: string | null,
  ) {
    return apiClient.get<TaskLabel[]>(
      `/projects/${projectId}/boards/${boardId}/tasks/labels`,
      authHeaders(token),
    );
  },

  createLabel(
    projectId: string,
    boardId: string,
    input: CreateTaskLabelInput,
    token?: string | null,
  ) {
    return apiClient.post<TaskLabel>(
      `/projects/${projectId}/boards/${boardId}/tasks/labels`,
      input,
      authHeaders(token),
    );
  },

  updateLabel(
    projectId: string,
    boardId: string,
    labelId: string,
    input: { name?: string; color?: string },
    token?: string | null,
  ) {
    return apiClient.patch<TaskLabel>(
      `/projects/${projectId}/boards/${boardId}/tasks/labels/${labelId}`,
      input,
      authHeaders(token),
    );
  },

  deleteLabel(
    projectId: string,
    boardId: string,
    labelId: string,
    token?: string | null,
  ) {
    return apiClient.delete<{ message: string; labelId: string }>(
      `/projects/${projectId}/boards/${boardId}/tasks/labels/${labelId}`,
      authHeaders(token),
    );
  },

  assignLabels(
    projectId: string,
    boardId: string,
    taskId: string,
    input: AssignTaskLabelsInput,
    token?: string | null,
  ) {
    return apiClient.post<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}/labels`,
      input,
      authHeaders(token),
    );
  },

  unassignLabel(
    projectId: string,
    boardId: string,
    taskId: string,
    labelId: string,
    token?: string | null,
  ) {
    return apiClient.delete<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}/labels/${labelId}`,
      authHeaders(token),
    );
  },

  // --- Dependencies ---

  addDependency(
    projectId: string,
    boardId: string,
    taskId: string,
    input: AddTaskDependencyInput,
    token?: string | null,
  ) {
    return apiClient.post<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}/dependencies`,
      input,
      authHeaders(token),
    );
  },

  removeDependency(
    projectId: string,
    boardId: string,
    taskId: string,
    dependsOnTaskId: string,
    token?: string | null,
  ) {
    return apiClient.delete<Task>(
      `/projects/${projectId}/boards/${boardId}/tasks/${taskId}/dependencies/${dependsOnTaskId}`,
      authHeaders(token),
    );
  },
};
