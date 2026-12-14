import { create } from 'zustand';
import {
  dedupeInflight,
  isCacheHit,
  useSummaryCacheStore,
  type CacheEntry,
} from '../../../lib/swr-cache';
import { toast } from '../../../store/toast.store';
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
  revalidating: boolean;
  creating: boolean;
  updating: boolean;
  deleting: boolean;
  columnCreating: boolean;
  columnUpdating: boolean;
  columnDeleting: boolean;
  error: string | null;
  boardsCache: Record<string, CacheEntry<BoardWithColumns[]>>;
  hydrateBoards: (
    projectId: string,
    boards: BoardWithColumns[],
    preferredBoardId?: string,
  ) => void;
  fetchBoards: (projectId: string, preferredBoardId?: string, force?: boolean) => Promise<void>;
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

const inflightBoardRequests = new Map<string, Promise<unknown>>();

export const useBoardStore = create<BoardState>((set, get) => ({
  activeProjectId: null,
  boards: [],
  currentBoard: null,
  loading: false,
  revalidating: false,
  creating: false,
  updating: false,
  deleting: false,
  columnCreating: false,
  columnUpdating: false,
  columnDeleting: false,
  error: null,
  boardsCache: {},

  setError: (msg) => set({ error: msg }),
  clearError: () => set({ error: null }),

  reset: () =>
    set({
      activeProjectId: null,
      boards: [],
      currentBoard: null,
      loading: false,
      revalidating: false,
      creating: false,
      updating: false,
      deleting: false,
      columnCreating: false,
      columnUpdating: false,
      columnDeleting: false,
      error: null,
      boardsCache: {},
    }),

  hydrateBoards: (projectId, boards, preferredBoardId) => {
    const preferred = preferredBoardId
      ? boards.find((b) => b.id === preferredBoardId)
      : undefined;
    const defaultBoard = boards.find((b) => b.isDefault);
    const currentBoard = preferred ?? (boards.length > 0 ? (defaultBoard ?? boards[0]) : null);
    set((s) => ({
      activeProjectId: projectId,
      boards,
      currentBoard,
      loading: false,
      revalidating: false,
      error: null,
      boardsCache: {
        ...s.boardsCache,
        [projectId]: { data: boards, fetchedAt: Date.now() },
      },
    }));
  },

  fetchBoards: async (projectId, preferredBoardId, force = false) => {
    const isSameProject = get().activeProjectId === projectId;
    const prevCurrentId = isSameProject ? get().currentBoard?.id : null;
    const cached = get().boardsCache[projectId];
    const hasFreshCache = !force && isCacheHit(cached);

    const pickCurrentBoard = (list: BoardWithColumns[]) => {
      const preferred = preferredBoardId
        ? list.find((b) => b.id === preferredBoardId)
        : undefined;
      const preserved = prevCurrentId
        ? list.find((b) => b.id === prevCurrentId)
        : undefined;
      const defaultBoard = list.find((b) => b.isDefault);
      return preferred ?? preserved ?? (list.length > 0 ? (defaultBoard ?? list[0]) : null);
    };

    if (hasFreshCache) {
      set({
        activeProjectId: projectId,
        boards: cached.data,
        currentBoard: pickCurrentBoard(cached.data),
        loading: false,
        revalidating: true,
        error: null,
      });
    } else {
      set({
        loading: true,
        revalidating: false,
        error: null,
        activeProjectId: projectId,
        ...(isSameProject ? {} : { boards: [], currentBoard: null }),
      });
    }

    try {
      const authToken = token();
      const boards = await dedupeInflight(
        inflightBoardRequests,
        `boards:${projectId}:${authToken ?? 'anon'}`,
        () => boardsApi.list(projectId, authToken),
      );
      set((s) => ({
        boardsCache: {
          ...s.boardsCache,
          [projectId]: { data: boards, fetchedAt: Date.now() },
        },
        ...(s.activeProjectId === projectId
          ? {
              boards,
              loading: false,
              revalidating: false,
              currentBoard: pickCurrentBoard(boards),
            }
          : {}),
      }));
    } catch (err) {
      set((s) =>
        s.activeProjectId === projectId
          ? {
              loading: false,
              revalidating: false,
              ...(hasFreshCache ? {} : { error: message(err, 'Failed to load boards') }),
            }
          : {},
      );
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
      set((s) => {
        const nextBoards = [...s.boards, board];
        return {
          creating: false,
          boards: nextBoards,
          currentBoard: board,
          boardsCache: {
            ...s.boardsCache,
            [projectId]: { data: nextBoards, fetchedAt: Date.now() },
          },
        };
      });
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Board created', board.name);
      return board;
    } catch (err) {
      const errMsg = message(err, 'Failed to create board');
      set({ creating: false, error: errMsg });
      toast.error('Failed to create board', errMsg);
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
        const nextBoards = s.boards.map((b) => (b.id === boardId ? mergeBoard(b) : b));
        return {
          updating: false,
          boards: nextBoards,
          currentBoard:
            s.currentBoard?.id === boardId
              ? mergeBoard(s.currentBoard)
              : s.currentBoard,
          boardsCache: {
            ...s.boardsCache,
            [projectId]: { data: nextBoards, fetchedAt: Date.now() },
          },
        };
      });
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Board updated', updated.name);
      return updated;
    } catch (err) {
      const errMsg = message(err, 'Failed to update board');
      set({ updating: false, error: errMsg });
      toast.error('Failed to update board', errMsg);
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
      await get().fetchBoards(projectId, undefined, true);
      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Board deleted');
      return true;
    } catch (err) {
      const errMsg = message(err, 'Failed to delete board');
      set({ deleting: false, error: errMsg });
      toast.error('Failed to delete board', errMsg);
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
      set((s) => ({
        updating: false,
        boardsCache: {
          ...s.boardsCache,
          [projectId]: { data: s.boards, fetchedAt: Date.now() },
        },
      }));
      toast.success('Board order saved');
      return true;
    } catch (err) {
      const errMsg = message(err, 'Failed to reorder boards');
      set({
        updating: false,
        boards: prevBoards,
        error: errMsg,
      });
      toast.error('Failed to reorder boards', errMsg);
      return false;
    }
  },

  setDefaultBoard: async (projectId, boardId) => {
    const prevBoards = get().boards;
    const prevCurrent = get().currentBoard;
    set((s) => ({
      updating: true,
      error: null,
      boards: s.boards.map((b) => ({ ...b, isDefault: b.id === boardId })),
      currentBoard: s.currentBoard
        ? { ...s.currentBoard, isDefault: s.currentBoard.id === boardId }
        : null,
    }));
    try {
      await boardsApi.setDefault(projectId, boardId, token());
      set((s) => ({
        updating: false,
        boardsCache: {
          ...s.boardsCache,
          [projectId]: { data: s.boards, fetchedAt: Date.now() },
        },
      }));
      toast.success('Default board updated');
      return true;
    } catch (err) {
      const errMsg = message(err, 'Failed to set default board');
      set({
        updating: false,
        boards: prevBoards,
        currentBoard: prevCurrent,
        error: errMsg,
      });
      toast.error('Failed to set default board', errMsg);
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
