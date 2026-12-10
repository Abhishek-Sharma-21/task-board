import { apiClient } from '../../../lib/api-client';
import type {
  Task,
  MyTaskItem,
  MySpaceResponse,
  TaskScopeFilter,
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

function buildScopeQuery(filter?: TaskScopeFilter): string {
  if (!filter) return '';
  const params = new URLSearchParams();
  if (filter.organizationId) params.set('organizationId', filter.organizationId);
  if (filter.workspaceType) params.set('workspaceType', filter.workspaceType);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const tasksApi = {
  // --- Cross-project tasks & dashboard ---

  listMy(token?: string | null, filter?: TaskScopeFilter) {
    return apiClient.get<MyTaskItem[]>(`/tasks/my${buildScopeQuery(filter)}`, authHeaders(token));
  },

  dashboard(token?: string | null, filter?: TaskScopeFilter) {
    return apiClient.get<DashboardOverviewResponse>(
      `/tasks/dashboard${buildScopeQuery(filter)}`,
      authHeaders(token),
    );
  },

  mySpace(token?: string | null) {
    return apiClient.get<MySpaceResponse>('/tasks/my-space', authHeaders(token));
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
