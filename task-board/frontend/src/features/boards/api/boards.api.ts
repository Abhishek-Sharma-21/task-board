import { apiClient } from '../../../lib/api-client';
import type {
  BoardWithColumns,
  BoardColumn,
  CreateBoardInput,
} from '../types/board.types';

function authHeaders(token: string | null | undefined): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

export const boardsApi = {
  list(projectId: string, token?: string | null) {
    return apiClient.get<BoardWithColumns[]>(
      `/projects/${projectId}/boards`,
      authHeaders(token),
    );
  },

  getById(
    projectId: string,
    boardId: string,
    token?: string | null,
  ) {
    return apiClient.get<BoardWithColumns>(
      `/projects/${projectId}/boards/${boardId}`,
      authHeaders(token),
    );
  },

  create(
    projectId: string,
    input: CreateBoardInput,
    token?: string | null,
  ) {
    return apiClient.post<BoardWithColumns>(
      `/projects/${projectId}/boards`,
      input,
      authHeaders(token),
    );
  },

  update(
    projectId: string,
    boardId: string,
    input: { name?: string; description?: string },
    token?: string | null,
  ) {
    return apiClient.patch<BoardWithColumns>(
      `/projects/${projectId}/boards/${boardId}`,
      input,
      authHeaders(token),
    );
  },

  remove(projectId: string, boardId: string, token?: string | null) {
    return apiClient.delete<{ message: string; boardId: string }>(
      `/projects/${projectId}/boards/${boardId}`,
      authHeaders(token),
    );
  },

  reorder(
    projectId: string,
    boardIds: string[],
    token?: string | null,
  ) {
    return apiClient.patch<{ message: string }>(
      `/projects/${projectId}/boards/reorder`,
      { boardIds },
      authHeaders(token),
    );
  },

  setDefault(
    projectId: string,
    boardId: string,
    token?: string | null,
  ) {
    return apiClient.patch<{ message: string; boardId: string }>(
      `/projects/${projectId}/boards/${boardId}/default`,
      undefined,
      authHeaders(token),
    );
  },

  // --- Column endpoints ---

  createColumn(
    projectId: string,
    boardId: string,
    input: {
      name: string;
      type?: string;
      color?: string;
      position?: number;
      workLimit?: number | null;
    },
    token?: string | null,
  ) {
    return apiClient.post<BoardColumn>(
      `/projects/${projectId}/boards/${boardId}/columns`,
      input,
      authHeaders(token),
    );
  },

  updateColumn(
    projectId: string,
    boardId: string,
    columnId: string,
    input: {
      name?: string;
      type?: string;
      color?: string;
      position?: number;
      workLimit?: number | null;
    },
    token?: string | null,
  ) {
    return apiClient.patch<BoardColumn>(
      `/projects/${projectId}/boards/${boardId}/columns/${columnId}`,
      input,
      authHeaders(token),
    );
  },

  removeColumn(
    projectId: string,
    boardId: string,
    columnId: string,
    token?: string | null,
  ) {
    return apiClient.delete<{ message: string; columnId: string }>(
      `/projects/${projectId}/boards/${boardId}/columns/${columnId}`,
      authHeaders(token),
    );
  },

  reorderColumns(
    projectId: string,
    boardId: string,
    columnIds: string[],
    token?: string | null,
  ) {
    return apiClient.patch<{ message: string }>(
      `/projects/${projectId}/boards/${boardId}/columns/reorder`,
      { columnIds },
      authHeaders(token),
    );
  },
};
