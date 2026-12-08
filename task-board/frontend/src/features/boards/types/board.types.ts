export type BoardColumnType = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CUSTOM';

export interface BoardColumn {
  id: string;
  boardId: string;
  name: string;
  type: BoardColumnType;
  color: string;
  position: number;
  workLimit?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Board {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface BoardWithColumns extends Board {
  columns: BoardColumn[];
}

export interface CreateBoardInput {
  name: string;
  description?: string;
  dueDate?: string;
}
