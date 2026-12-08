import { BoardColumnType } from './entities/board-column.entity.js';

export interface DefaultBoardColumnSpec {
  name: string;
  type: BoardColumnType;
  color: string;
  position: number;
}

export const DEFAULT_BOARD_COLUMNS: readonly DefaultBoardColumnSpec[] = [
  { name: 'To Do', type: BoardColumnType.TODO, color: '#808080', position: 0 },
  {
    name: 'In Progress',
    type: BoardColumnType.IN_PROGRESS,
    color: '#3B82F6',
    position: 1,
  },
  {
    name: 'Review',
    type: BoardColumnType.REVIEW,
    color: '#F59E0B',
    position: 2,
  },
  { name: 'Done', type: BoardColumnType.DONE, color: '#10B981', position: 3 },
];
