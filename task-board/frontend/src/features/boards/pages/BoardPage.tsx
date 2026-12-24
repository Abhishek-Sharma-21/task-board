import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { ExternalLink, Layers, Pencil, Plus, Search, Star, Tag, Trash2, X } from 'lucide-react';
import { KanbanBoardSkeleton, KanbanColumnsSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../../auth/store/auth.store';
import type { ProjectMember } from '../../projects/types/project.types';
import { AssignTaskModal } from '../../tasks/components/AssignTaskModal';
import { fetchAssignableMembers } from '../../tasks/components/assignable-members';
import { ManageLabelsModal } from '../../tasks/components/ManageLabelsModal';
import { TaskCard } from '../../tasks/components/TaskCard';
import { TaskDetailModal } from '../../tasks/components/TaskDetailModal';
import { TaskFormModal } from '../../tasks/components/TaskFormModal';
import { useTaskStore } from '../../tasks/store/tasks.store';
import type { Task, TaskPriority } from '../../tasks/types/task.types';
import {
  BoardFormModal,
  ConfirmDeleteModal,
  ManageBoardsModal,
} from '../components/BoardModals';
import { KanbanColumn } from '../components/KanbanColumn';
import { useBoardStore } from '../store/boards.store';

export function BoardPage({
  organizationId: orgIdParam,
  projectId: projectIdParam,
  isPersonal = false,
  embeddedTabs = false,
  preloadedBoardId = null,
  preloadedMembers,
}: {
  organizationId?: string;
  projectId?: string;
  isPersonal?: boolean;
  embeddedTabs?: boolean;
  preloadedBoardId?: string | null;
  preloadedMembers?: ProjectMember[];
} = {}) {
  const params = useParams<{ organizationId?: string; projectId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const preferredBoardId = searchParams.get('boardId') ?? undefined;
  const taskIdToOpen = searchParams.get('taskId');
  const preferredBoardIdRef = useRef(preferredBoardId);
  preferredBoardIdRef.current = preferredBoardId;

  const isEmbedded = Boolean(orgIdParam && projectIdParam);
  const organizationId = (orgIdParam ?? params.organizationId) ?? '';
  const projectId = (projectIdParam ?? params.projectId) ?? '';
  const isPersonalRoute = isPersonal || (!orgIdParam && !params.organizationId);

  const {
    boards,
    currentBoard,
    loading,
    creating,
    updating,
    deleting,
    error: boardError,
    fetchBoards,
    createBoard,
    updateBoard,
    deleteBoard,
    reorderBoards,
    setDefaultBoard,
    setCurrentBoard,
    clearError: clearBoardError,
  } = useBoardStore();

  const {
    activeBoardId,
    tasks,
    labels,
    loading: tasksLoading,
    creating: taskCreating,
    error: taskError,
    fetchTasks,
    fetchLabels,
    createTask,
    moveTask,
    createLabel,
    updateLabel,
    deleteLabel,
    clearError: clearTaskError,
  } = useTaskStore();

  const [members, setMembers] = useState<ProjectMember[]>(preloadedMembers ?? []);
  const consumedPreloadedBoardRef = useRef<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'ALL'>('ALL');
  const [labelFilter, setLabelFilter] = useState<string>('ALL');

  // Modals
  const [boardModalMode, setBoardModalMode] = useState<'create' | 'edit' | null>(null);
  const [confirmDeleteBoard, setConfirmDeleteBoard] = useState(false);
  const [createTaskColumnId, setCreateTaskColumnId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [assignTaskId, setAssignTaskId] = useState<string | null>(null);
  const [showLabelsModal, setShowLabelsModal] = useState(false);
  const [showManageBoards, setShowManageBoards] = useState(false);

  // Drag overlay state
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (!projectId) return;
    if (!isEmbedded || useBoardStore.getState().activeProjectId !== projectId) {
      void fetchBoards(projectId, preferredBoardIdRef.current);
    }
    if (isEmbedded && preloadedMembers !== undefined) {
      setMembers(preloadedMembers);
      return;
    }
    const token = useAuthStore.getState().accessToken;
    void fetchAssignableMembers(projectId, token).then(setMembers);
  }, [projectId, isEmbedded, preloadedMembers, fetchBoards]);

  const board = currentBoard ?? boards[0] ?? null;

  const syncBoardUrl = (boardId: string | undefined) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (boardId) {
          next.set('boardId', boardId);
        } else {
          next.delete('boardId');
        }
        return next;
      },
      { replace: true },
    );
  };

  useEffect(() => {
    if (!projectId || !board?.id) return;
    if (
      isEmbedded &&
      preloadedBoardId === board.id &&
      consumedPreloadedBoardRef.current !== board.id &&
      useTaskStore.getState().activeBoardId === board.id
    ) {
      consumedPreloadedBoardRef.current = board.id;
      return;
    }
    void fetchTasks(projectId, board.id);
    void fetchLabels(projectId, board.id);
  }, [projectId, board?.id, isEmbedded, preloadedBoardId, fetchTasks, fetchLabels]);

  useEffect(() => {
    if (
      !taskIdToOpen ||
      !board?.id ||
      activeBoardId !== board.id ||
      tasksLoading
    ) {
      return;
    }

    if (!tasks.some((task) => task.id === taskIdToOpen)) return;

    setSelectedTaskId(taskIdToOpen);
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete('taskId');
        return next;
      },
      { replace: true },
    );
  }, [
    activeBoardId,
    board?.id,
    setSearchParams,
    taskIdToOpen,
    tasks,
    tasksLoading,
  ]);

  const activeError = boardError ?? taskError;

  useEffect(() => {
    if (!activeError) return;
    const timer = window.setTimeout(() => {
      clearBoardError();
      clearTaskError();
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [activeError, clearBoardError, clearTaskError]);

  const columns = useMemo(
    () => [...(board?.columns ?? [])].sort((a, b) => a.position - b.position),
    [board?.columns],
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (q) {
        const matchesText =
          task.title.toLowerCase().includes(q) ||
          (task.description ?? '').toLowerCase().includes(q);
        if (!matchesText) return false;
      }
      if (priorityFilter !== 'ALL' && task.priority !== priorityFilter) {
        return false;
      }
      if (labelFilter !== 'ALL' && !task.labels.some((l) => l.id === labelFilter)) {
        return false;
      }
      return true;
    });
  }, [tasks, searchQuery, priorityFilter, labelFilter]);

  const tasksByColumn = useMemo(() => {
    const map = new Map<string, Task[]>();
    columns.forEach((col) => map.set(col.id, []));
    const sorted = [...filteredTasks].sort((a, b) => a.position - b.position);
    sorted.forEach((task) => {
      const bucket = map.get(task.boardColumnId);
      if (bucket) {
        bucket.push(task);
      } else {
        map.set(task.boardColumnId, [task]);
      }
    });
    return map;
  }, [columns, filteredTasks]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId],
  );

  const assignTargetTask = useMemo(
    () => tasks.find((t) => t.id === assignTaskId) ?? null,
    [tasks, assignTaskId],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 || priorityFilter !== 'ALL' || labelFilter !== 'ALL';

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as
      | { type: 'task'; task: Task }
      | undefined;
    if (data?.type === 'task') {
      setActiveTask(data.task);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null);
    const { active, over } = event;
    if (!over || !board || active.id === over.id) return;

    const activeData = active.data.current as
      | { type: 'task'; task: Task }
      | undefined;
    if (activeData?.type !== 'task') return;

    const draggedTask = activeData.task;
    const overData = over.data.current as
      | { type: 'task'; task: Task }
      | { type: 'column'; column: { id: string } }
      | undefined;

    let targetColumnId = draggedTask.boardColumnId;
    let targetPosition: number | undefined;

    if (overData?.type === 'column') {
      targetColumnId = overData.column.id;
      targetPosition = (tasksByColumn.get(targetColumnId) ?? []).length;
    } else if (overData?.type === 'task') {
      targetColumnId = overData.task.boardColumnId;
      const colTasks = tasksByColumn.get(targetColumnId) ?? [];
      const overIndex = colTasks.findIndex((t) => t.id === overData.task.id);
      targetPosition = overIndex >= 0 ? overIndex : undefined;
    }

    if (
      targetColumnId === draggedTask.boardColumnId &&
      targetPosition === undefined
    ) {
      return;
    }

    void moveTask(projectId, board.id, draggedTask.id, {
      boardColumnId: targetColumnId,
      position: targetPosition,
    });
  };

  if (loading && boards.length === 0) {
    return <KanbanBoardSkeleton isEmbedded={isEmbedded} />;
  }

  return (
    <div
      style={{
        width: '100%',
        padding: isEmbedded ? 0 : '24px 32px',
        maxWidth: 1600,
        margin: '0 auto',
        display: 'grid',
        gap: 18,
      }}
    >
      {/* Top header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {!isEmbedded && (
            <button
              type="button"
              onClick={() =>
                navigate(
                  isPersonalRoute
                    ? `/personal/projects/${projectId}`
                    : `/organizations/${organizationId}/projects/${projectId}`,
                )
              }
              className="btn-ghost"
              style={{ minHeight: 40, padding: '0 14px', fontSize: 13 }}
            >
              &larr; Back to project
            </button>
          )}
          <div>
            {!isEmbedded && (
              <div className="crumb" style={{ textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 11 }}>
                Kanban Board
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: isEmbedded ? 22 : 26, fontWeight: 700, color: '#1B1D2A' }}>
                {board ? board.name : 'Project Boards'}
              </h1>
              {board?.isDefault && (
                <span className="pill" style={{ background: '#EEEDFB', color: '#3B36C4' }}>
                  Default
                </span>
              )}
            </div>
            {board?.description && (
              <p className="muted" style={{ margin: '4px 0 0' }}>
                {board.description}
              </p>
            )}
          </div>
        </div>

        {/* Board actions */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {!embeddedTabs && boards.length > 1 && board && (
            <select
              aria-label="Select board"
              value={board.id}
              onChange={(e) => {
                const selected = boards.find((b) => b.id === e.target.value);
                if (selected) {
                  setCurrentBoard(selected);
                  syncBoardUrl(selected.id);
                }
              }}
              style={{
                minHeight: 40,
                padding: '0 12px',
                borderRadius: 10,
                border: '1px solid #DDDBD3',
                background: '#fff',
                fontSize: 13,
                color: '#1B1D2A',
              }}
            >
              {boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.isDefault ? ' (default)' : ''}
                </option>
              ))}
            </select>
          )}
          {boards.length > 1 && board && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setShowManageBoards(true)}
              style={{ minHeight: 40, padding: '0 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Layers size={14} /> Manage boards
            </button>
          )}

          {isEmbedded && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() =>
                navigate(
                  `${
                    isPersonalRoute
                      ? `/personal/projects/${projectId}/board`
                      : `/organizations/${organizationId}/projects/${projectId}/board`
                  }${board ? `?boardId=${board.id}` : ''}`,
                )
              }
              style={{ minHeight: 40, padding: '0 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <ExternalLink size={14} /> Full view
            </button>
          )}

          {board && (
            <>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setBoardModalMode('edit')}
                style={{ minHeight: 40, padding: '0 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Pencil size={14} /> Edit board
              </button>
              {!board.isDefault && (
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={updating}
                  onClick={() => void setDefaultBoard(projectId, board.id)}
                  style={{ minHeight: 40, padding: '0 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Star size={14} /> Set default
                </button>
              )}
              <button
                type="button"
                disabled={deleting || boards.length <= 1}
                onClick={() => setConfirmDeleteBoard(true)}
                title={boards.length <= 1 ? 'A project must have at least one board' : 'Delete board'}
                style={{
                  minHeight: 40,
                  padding: '0 12px',
                  borderRadius: 10,
                  border: '1px solid #FECACA',
                  background: '#fff',
                  color: boards.length <= 1 ? '#9CA3AF' : '#B91C1C',
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: boards.length <= 1 || deleting ? 'not-allowed' : 'pointer',
                }}
              >
                <Trash2 size={14} /> Delete
              </button>
            </>
          )}

          {!embeddedTabs && (
            <button
              type="button"
              className="btn-primary"
              disabled={creating}
              onClick={() => setBoardModalMode('create')}
              style={{ minHeight: 40, padding: '0 16px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={15} /> New Board
            </button>
          )}
        </div>
      </div>

      {/* Dismissible error banner */}
      {activeError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '10px 14px',
            borderRadius: 10,
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          <span>{activeError}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => {
              clearBoardError();
              clearTaskError();
            }}
            style={{ border: 0, background: 'none', color: '#B91C1C', display: 'inline-flex' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Empty state if no boards */}
      {!board ? (
        <div className="empty" style={{ textAlign: 'center', padding: '64px 24px', display: 'grid', gap: 12, justifyItems: 'center' }}>
          <div style={{ fontSize: 40 }}>📋</div>
          <h2 style={{ margin: 0, fontSize: 20, color: '#1B1D2A' }}>No boards yet</h2>
          <p className="muted" style={{ margin: 0, maxWidth: 420 }}>
            Create your first Kanban board with To Do, In Progress, Review, and Done columns.
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setBoardModalMode('create')}
            style={{ marginTop: 6 }}
          >
            + Create First Board
          </button>
        </div>
      ) : (
        <>
          {/* Filter & action toolbar */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              padding: '10px 14px',
              background: '#FAF9F6',
              border: '1px solid #E7E5DF',
              borderRadius: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 }}>
              <div style={{ position: 'relative', minWidth: 200, flex: '1 1 220px', maxWidth: 300 }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#6A6E85' }}
                />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks on board..."
                  style={{
                    width: '100%',
                    padding: '7px 10px 7px 32px',
                    borderRadius: 8,
                    border: '1px solid #DDDBD3',
                    background: '#fff',
                    fontSize: 13,
                  }}
                />
              </div>

              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'ALL')}
                style={{
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: '1px solid #DDDBD3',
                  background: '#fff',
                  fontSize: 13,
                }}
              >
                <option value="ALL">All priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>

              {labels.length > 0 && (
                <select
                  aria-label="Filter by label"
                  value={labelFilter}
                  onChange={(e) => setLabelFilter(e.target.value)}
                  style={{
                    padding: '7px 10px',
                    borderRadius: 8,
                    border: '1px solid #DDDBD3',
                    background: '#fff',
                    fontSize: 13,
                  }}
                >
                  <option value="ALL">All labels</option>
                  {labels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    setSearchQuery('');
                    setPriorityFilter('ALL');
                    setLabelFilter('ALL');
                  }}
                  style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                >
                  Clear filters
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="muted" style={{ fontSize: 12 }}>
                {filteredTasks.length} task{filteredTasks.length !== 1 ? 's' : ''}
                {tasksLoading ? ' (syncing…)' : ''}
              </span>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowLabelsModal(true)}
                style={{ minHeight: 36, padding: '0 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Tag size={14} /> Labels
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={columns.length === 0}
                onClick={() => setCreateTaskColumnId(columns[0]?.id ?? null)}
                style={{ minHeight: 36, padding: '0 14px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={14} /> New Task
              </button>
            </div>
          </div>

          {/* Static 4-Column Kanban Board */}
          {tasksLoading && tasks.length === 0 ? (
            <KanbanColumnsSkeleton
              columns={columns.length || 4}
              cardsPerColumn={2}
              label="Loading board tasks"
            />
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCorners}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <div
                style={{
                  display: 'flex',
                  gap: 16,
                  overflowX: 'auto',
                  paddingBottom: 16,
                  alignItems: 'stretch',
                }}
              >
                {columns.map((column) => (
                  <KanbanColumn
                    key={column.id}
                    column={column}
                    tasks={tasksByColumn.get(column.id) ?? []}
                    onAddTask={() => setCreateTaskColumnId(column.id)}
                    onSelectTask={(taskId) => setSelectedTaskId(taskId)}
                    onAssignTask={(taskId) => setAssignTaskId(taskId)}
                  />
                ))}
              </div>

              <DragOverlay>
                {activeTask ? (
                  <div style={{ width: 276, transform: 'rotate(2deg)' }}>
                    <TaskCard task={activeTask} isDragging />
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}
        </>
      )}

      {/* Board Create / Edit Modal */}
      <BoardFormModal
        open={boardModalMode !== null}
        mode={boardModalMode ?? 'create'}
        initialName={boardModalMode === 'edit' ? board?.name ?? '' : ''}
        initialDescription={boardModalMode === 'edit' ? board?.description ?? '' : ''}
        submitting={boardModalMode === 'edit' ? updating : creating}
        onClose={() => setBoardModalMode(null)}
        onSubmit={async (values) => {
          if (boardModalMode === 'edit' && board) {
            const updated = await updateBoard(projectId, board.id, values);
            if (updated) {
              setBoardModalMode(null);
              void fetchBoards(projectId);
            }
          } else {
            const created = await createBoard(projectId, values);
            if (created) {
              syncBoardUrl(created.id);
              setBoardModalMode(null);
            }
          }
        }}
      />

      {/* Delete Board Confirmation */}
      <ConfirmDeleteModal
        open={confirmDeleteBoard && Boolean(board)}
        title="Delete board"
        description={`Are you sure you want to delete "${board?.name ?? ''}"? All tasks must be moved or deleted first.`}
        confirmLabel="Delete board"
        deleting={deleting}
        onClose={() => setConfirmDeleteBoard(false)}
        onConfirm={async () => {
          if (!board) return;
          const ok = await deleteBoard(projectId, board.id);
          if (ok) {
            syncBoardUrl(useBoardStore.getState().currentBoard?.id);
            setConfirmDeleteBoard(false);
          }
        }}
      />

      {/* Create Task Modal */}
      {board && (
        <TaskFormModal
          open={createTaskColumnId !== null}
          onClose={() => setCreateTaskColumnId(null)}
          columns={columns}
          defaultColumnId={createTaskColumnId}
          labels={labels}
          members={members}
          creating={taskCreating}
          onSubmit={async (input) => {
            const created = await createTask(projectId, board.id, input);
            if (created) setCreateTaskColumnId(null);
          }}
        />
      )}

      {/* Task Detail Modal */}
      {board && (
        <TaskDetailModal
          task={selectedTask}
          onClose={() => setSelectedTaskId(null)}
          onSelectTask={(taskId) => setSelectedTaskId(taskId)}
          projectId={projectId}
          boardId={board.id}
          columns={columns}
          allTasks={tasks}
          labels={labels}
          members={members}
        />
      )}

      {/* Quick Assign Modal */}
      {board && (
        <AssignTaskModal
          task={assignTargetTask}
          onClose={() => setAssignTaskId(null)}
          projectId={projectId}
          boardId={board.id}
          members={members}
        />
      )}

      {/* Labels Modal */}
      {board && (
        <ManageLabelsModal
          open={showLabelsModal}
          onClose={() => setShowLabelsModal(false)}
          labels={labels}
          creating={taskCreating}
          onCreateLabel={async (input) => {
            await createLabel(projectId, board.id, input);
          }}
          onUpdateLabel={async (labelId, input) => {
            await updateLabel(projectId, board.id, labelId, input);
          }}
          onDeleteLabel={async (labelId) => {
            await deleteLabel(projectId, board.id, labelId);
          }}
        />
      )}

      {/* Manage Boards Modal */}
      <ManageBoardsModal
        open={showManageBoards}
        boards={boards}
        currentBoardId={board?.id}
        updating={updating}
        onClose={() => setShowManageBoards(false)}
        onSelectBoard={(b) => {
          setCurrentBoard(b);
          syncBoardUrl(b.id);
        }}
        onSetDefault={async (boardId) => {
          await setDefaultBoard(projectId, boardId);
        }}
        onReorderBoards={async (boardIds) => {
          await reorderBoards(projectId, boardIds);
        }}
      />
    </div>
  );
}
