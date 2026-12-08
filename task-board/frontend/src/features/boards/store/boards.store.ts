import { create } from 'zustand';
import { useAuthStore } from '../../auth/store/auth.store';
import { boardsApi } from '../api/boards.api';
import type {
  BoardWithColumns,
  BoardColumn,
  CreateBoardInput,
} from '../types/board.types';

interface BoardState {
  activeProjectId: string | null;
  boards: BoardWithColumns[];
  currentBoard: BoardWithColumns | null;
  loading: boolean;
  creating: boolean;
  updating: boolean;
  deleting: boolean;
  columnCreating: boolean;
  columnUpdating: boolean;
  columnDeleting: boolean;
  error: string | null;
  fetchBoards: (projectId: string, preferredBoardId?: string) => Promise<void>;
  fetchBoardById: (
    projectId: string,
    boardId: string,
  ) => Promise<BoardWithColumns | null>;
  createBoard: (
    projectId: string,
    input: CreateBoardInput,
  ) => Promise<BoardWithColumns | null>;
  updateBoard: (
    projectId: string,
    boardId: string,
    input: { name?: string; description?: string },
  ) => Promise<BoardWithColumns | null>;
  deleteBoard: (projectId: string, boardId: string) => Promise<boolean>;
  reorderBoards: (projectId: string, boardIds: string[]) => Promise<boolean>;
  setDefaultBoard: (
    projectId: string,
    boardId: string,
  ) => Promise<boolean>;
  setCurrentBoard: (board: BoardWithColumns | null) => void;
  createColumn: (
    projectId: string,
    boardId: string,
    input: {
      name: string;
      type?: string;
      color?: string;
      position?: number;
      workLimit?: number | null;
    },
  ) => Promise<BoardColumn | null>;
  updateColumn: (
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
  ) => Promise<BoardColumn | null>;
  deleteColumn: (
    projectId: string,
    boardId: string,
    columnId: string,
  ) => Promise<boolean>;
  reorderColumns: (
    projectId: string,
    boardId: string,
    columnIds: string[],
  ) => Promise<boolean>;
  setError: (message: string | null) => void;
  clearError: () => void;
  reset: () => void;
}

function token() {
  return useAuthStore.getState().accessToken;
}

function message(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

export const useBoardStore = create<BoardState>((set, get) => ({
  activeProjectId: null,
  boards: [],
  currentBoard: null,
  loading: false,
  creating: false,
  updating: false,
  deleting: false,
  columnCreating: false,
  columnUpdating: false,
  columnDeleting: false,
  error: null,

  setError: (msg) => set({ error: msg }),
  clearError: () => set({ error: null }),

  reset: () =>
    set({
      activeProjectId: null,
      boards: [],
      currentBoard: null,
      loading: false,
      creating: false,
      updating: false,
      deleting: false,
      columnCreating: false,
      columnUpdating: false,
      columnDeleting: false,
      error: null,
    }),

  fetchBoards: async (projectId, preferredBoardId) => {
    const isSameProject = get().activeProjectId === projectId;
    const prevCurrentId = isSameProject ? get().currentBoard?.id : null;
    set({
      loading: true,
      error: null,
      activeProjectId: projectId,
      ...(isSameProject ? {} : { boards: [], currentBoard: null }),
    });
    try {
      const boards = await boardsApi.list(projectId, token());
      if (get().activeProjectId !== projectId) return;
      const preferred = preferredBoardId
        ? boards.find((b) => b.id === preferredBoardId)
        : undefined;
      const preserved = prevCurrentId
        ? boards.find((b) => b.id === prevCurrentId)
        : undefined;
      const defaultBoard = boards.find((b) => b.isDefault);
      set({
        boards,
        loading: false,
        currentBoard:
          preferred ??
          preserved ??
          (boards.length > 0 ? (defaultBoard ?? boards[0]) : null),
      });
    } catch (err) {
      if (get().activeProjectId !== projectId) return;
      set({ loading: false, error: message(err, 'Failed to load boards') });
    }
  },

  fetchBoardById: async (projectId, boardId) => {
    set({ loading: true, error: null });
    try {
      const board = await boardsApi.getById(projectId, boardId, token());
      set({ currentBoard: board, loading: false });
      return board;
    } catch (err) {
      set({ loading: false, error: message(err, 'Failed to load board') });
      return null;
    }
  },

  createBoard: async (projectId, input) => {
    set({ creating: true, error: null });
    try {
      const board = await boardsApi.create(projectId, input, token());
      set((s) => ({
        creating: false,
        boards: [...s.boards, board],
        currentBoard: board,
      }));
      return board;
    } catch (err) {
      set({ creating: false, error: message(err, 'Failed to create board') });
      return null;
    }
  },

  updateBoard: async (projectId, boardId, input) => {
    set({ updating: true, error: null });
    try {
      const updated = await boardsApi.update(projectId, boardId, input, token());
      set((s) => {
        const mergeBoard = (existing: BoardWithColumns): BoardWithColumns => ({
          ...existing,
          ...updated,
          columns: updated.columns ?? existing.columns,
        });
        return {
          updating: false,
          boards: s.boards.map((b) => (b.id === boardId ? mergeBoard(b) : b)),
          currentBoard:
            s.currentBoard?.id === boardId
              ? mergeBoard(s.currentBoard)
              : s.currentBoard,
        };
      });
      return updated;
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to update board') });
      return null;
    }
  },

  deleteBoard: async (projectId, boardId) => {
    set({ deleting: true, error: null });
    try {
      await boardsApi.remove(projectId, boardId, token());
      const remaining = get().boards.filter((b) => b.id !== boardId);
      set((s) => ({
        deleting: false,
        boards: remaining,
        currentBoard:
          s.currentBoard?.id === boardId
            ? remaining.find((b) => b.isDefault) ?? remaining[0] ?? null
            : s.currentBoard,
      }));
      // Refresh to get promoted default board if deleted board was default
      await get().fetchBoards(projectId);
      return true;
    } catch (err) {
      set({ deleting: false, error: message(err, 'Failed to delete board') });
      return false;
    }
  },

  reorderBoards: async (projectId, boardIds) => {
    const prevBoards = get().boards;
    const idToBoard = new Map(prevBoards.map((b) => [b.id, b]));
    const optimistic = boardIds
      .map((id) => idToBoard.get(id))
      .filter((b): b is BoardWithColumns => Boolean(b));
    set({ updating: true, error: null, boards: optimistic });
    try {
      await boardsApi.reorder(projectId, boardIds, token());
      set({ updating: false });
      return true;
    } catch (err) {
      set({
        updating: false,
        boards: prevBoards,
        error: message(err, 'Failed to reorder boards'),
      });
      return false;
    }
  },

  setDefaultBoard: async (projectId, boardId) => {
    set({ updating: true, error: null });
    try {
      await boardsApi.setDefault(projectId, boardId, token());
      set((s) => ({
        updating: false,
        boards: s.boards.map((b) => ({ ...b, isDefault: b.id === boardId })),
        currentBoard: s.currentBoard
          ? { ...s.currentBoard, isDefault: s.currentBoard.id === boardId }
          : null,
      }));
      return true;
    } catch (err) {
      set({ updating: false, error: message(err, 'Failed to set default board') });
      return false;
    }
  },

  setCurrentBoard: (board) => set({ currentBoard: board }),

  createColumn: async (projectId, boardId, input) => {
    set({ columnCreating: true, error: null });
    try {
      const column = await boardsApi.createColumn(
        projectId,
        boardId,
        input,
        token(),
      );
      set((s) => ({
        columnCreating: false,
        boards: s.boards.map((b) =>
          b.id === boardId ? { ...b, columns: [...b.columns, column] } : b,
        ),
        currentBoard:
          s.currentBoard?.id === boardId
            ? {
                ...s.currentBoard,
                columns: [...s.currentBoard.columns, column],
              }
            : s.currentBoard,
      }));
      return column;
    } catch (err) {
      set({
        columnCreating: false,
        error: message(err, 'Failed to create column'),
      });
      return null;
    }
  },

  updateColumn: async (projectId, boardId, columnId, input) => {
    set({ columnUpdating: true, error: null });
    try {
      const column = await boardsApi.updateColumn(
        projectId,
        boardId,
        columnId,
        input,
        token(),
      );
      set((s) => ({
        columnUpdating: false,
        boards: s.boards.map((b) =>
          b.id === boardId
            ? {
                ...b,
                columns: b.columns.map((c) => (c.id === columnId ? column : c)),
              }
            : b,
        ),
        currentBoard:
          s.currentBoard?.id === boardId
            ? {
                ...s.currentBoard,
                columns: s.currentBoard.columns.map((c) =>
                  c.id === columnId ? column : c,
                ),
              }
            : s.currentBoard,
      }));
      return column;
    } catch (err) {
      set({ columnUpdating: false, error: message(err, 'Failed to update column') });
      return null;
    }
  },

  deleteColumn: async (projectId, boardId, columnId) => {
    set({ columnDeleting: true, error: null });
    try {
      await boardsApi.removeColumn(projectId, boardId, columnId, token());
      set((s) => ({
        columnDeleting: false,
        boards: s.boards.map((b) =>
          b.id === boardId
            ? {
                ...b,
                columns: b.columns
                  .filter((c) => c.id !== columnId)
                  .map((c, idx) => ({ ...c, position: idx })),
              }
            : b,
        ),
        currentBoard:
          s.currentBoard?.id === boardId
            ? {
                ...s.currentBoard,
                columns: s.currentBoard.columns
                  .filter((c) => c.id !== columnId)
                  .map((c, idx) => ({ ...c, position: idx })),
              }
            : s.currentBoard,
      }));
      return true;
    } catch (err) {
      set({ columnDeleting: false, error: message(err, 'Failed to delete column') });
      return false;
    }
  },

  reorderColumns: async (projectId, boardId, columnIds) => {
    const prevBoards = get().boards;
    const prevCurrent = get().currentBoard;
    const targetBoard = prevBoards.find((b) => b.id === boardId) ?? prevCurrent;
    const idToCol = new Map(
      (targetBoard?.columns ?? []).map((c) => [c.id, c]),
    );
    const reordered = columnIds
      .map((id, idx) => {
        const col = idToCol.get(id);
        return col ? { ...col, position: idx } : null;
      })
      .filter((c): c is BoardColumn => Boolean(c));

    set((s) => ({
      columnUpdating: true,
      error: null,
      boards: s.boards.map((b) =>
        b.id === boardId ? { ...b, columns: reordered } : b,
      ),
      currentBoard:
        s.currentBoard?.id === boardId
          ? { ...s.currentBoard, columns: reordered }
          : s.currentBoard,
    }));

    try {
      await boardsApi.reorderColumns(projectId, boardId, columnIds, token());
      set({ columnUpdating: false });
      return true;
    } catch (err) {
      set({
        columnUpdating: false,
        boards: prevBoards,
        currentBoard: prevCurrent,
        error: message(err, 'Failed to reorder columns'),
      });
      return false;
    }
  },
}));
