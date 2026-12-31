import { useEffect, useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertTriangle, Plus } from 'lucide-react';
import { Pagination } from '../../../components/ui/Pagination';
import { TaskCard } from '../../tasks/components/TaskCard';
import { COLUMN_TYPE_CONFIG } from '../../tasks/components/task-ui.utils';
import type { Task } from '../../tasks/types/task.types';
import type { BoardColumn, BoardColumnType } from '../types/board.types';

function SortableTaskItem({
  task,
  columnType,
  canEdit,
  onSelect,
  onAssign,
}: {
  task: Task;
  columnType: BoardColumnType;
  canEdit: boolean;
  onSelect: () => void;
  onAssign?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', task },
    disabled: !canEdit,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
    >
      <TaskCard
        task={task}
        columnType={columnType}
        onClick={onSelect}
        onAssignClick={onAssign}
        dragHandleProps={canEdit ? { ...attributes, ...listeners } : undefined}
        isDragging={isDragging}
      />
    </div>
  );
}

interface KanbanColumnProps {
  column: BoardColumn;
  tasks: Task[];
  canCreate?: boolean;
  canEdit?: boolean;
  onAddTask: () => void;
  onSelectTask: (taskId: string) => void;
  onAssignTask: (taskId: string) => void;
}

const COLUMN_PAGE_SIZE = 10;

/** Static workflow Kanban column supporting droppable task drag-and-drop, quick task creation, and page-wise pagination. */
export function KanbanColumn({
  column,
  tasks,
  canCreate = true,
  canEdit = true,
  onAddTask,
  onSelectTask,
  onAssignTask,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: 'column', column },
    disabled: !canEdit,
  });

  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(tasks.length / COLUMN_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const visibleTasks = tasks.slice(
    (currentPage - 1) * COLUMN_PAGE_SIZE,
    currentPage * COLUMN_PAGE_SIZE,
  );

  const typeMeta = COLUMN_TYPE_CONFIG[column.type] ?? COLUMN_TYPE_CONFIG.CUSTOM;
  const overWip = column.workLimit != null && tasks.length > column.workLimit;

  return (
    <section
      ref={setNodeRef}
      className="col"
      style={{
        minWidth: 220,
        flex: '1 1 220px',
        border: overWip
          ? '1px solid #FCA5A5'
          : isOver
            ? '1.5px solid #5E4AE8'
            : '1px solid #E6E2F5',
        background: isOver ? '#EAE7F8' : undefined,
        transition: 'border-color 0.15s ease, background-color 0.15s ease',
      }}
    >
      {/* Color accent bar */}
      <div
        style={{
          height: 4,
          borderRadius: 999,
          background: column.color || typeMeta.color,
          margin: '0 2px',
        }}
      />

      {/* Column header */}
      <div className="ch" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
          <div
            title={column.name}
            style={{
              fontWeight: 700,
              fontSize: 14,
              color: '#181A2C',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {column.name}
          </div>
          <span
            style={{
              background: overWip ? '#FEE2E2' : '#fff',
              color: overWip ? '#B91C1C' : '#4A4E6C',
              border: overWip ? '1px solid #FCA5A5' : '1px solid #E6E2F5',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
            }}
            title={column.workLimit ? `WIP limit: ${column.workLimit}` : undefined}
          >
            {overWip && <AlertTriangle size={11} />}
            {tasks.length}
            {column.workLimit ? `/${column.workLimit}` : ''}
          </span>
        </div>

        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: 999,
            background: typeMeta.bg,
            color: typeMeta.color,
            letterSpacing: '.03em',
            flexShrink: 0,
          }}
        >
          {typeMeta.label}
        </span>
      </div>

      {/* Tasks list */}
      <SortableContext items={visibleTasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            minHeight: 140,
            flex: 1,
          }}
        >
          {tasks.length === 0 ? (
            <div
              style={{
                border: '1.5px dashed #C9C2E6',
                borderRadius: 14,
                padding: '26px 12px',
                textAlign: 'center',
                color: '#747896',
                fontSize: 12.5,
                background: 'rgba(255, 255, 255, 0.45)',
              }}
            >
              Drop tasks here or add one below
            </div>
          ) : (
            visibleTasks.map((task) => (
              <SortableTaskItem
                key={task.id}
                task={task}
                columnType={column.type}
                canEdit={canEdit}
                onSelect={() => onSelectTask(task.id)}
                onAssign={canEdit ? () => onAssignTask(task.id) : undefined}
              />
            ))
          )}
        </div>
      </SortableContext>

      {totalPages > 1 && (
        <div style={{ paddingTop: 4 }}>
          <Pagination
            compact
            page={currentPage}
            totalPages={totalPages}
            pageSize={COLUMN_PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Quick add task */}
      {canCreate && (
        <button
          type="button"
          className="add"
          onClick={onAddTask}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5.5 }}
        >
          <Plus size={15} /> Add task
        </button>
      )}
    </section>
  );
}
