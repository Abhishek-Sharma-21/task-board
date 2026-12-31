import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Clock,
  Columns3,
  ExternalLink,
  List,
  Plus,
  Search,
  Tag,
  UserPlus,
  X,
} from 'lucide-react';
import { Pagination } from '../../../components/ui/Pagination';
import { Select } from '../../../components/ui/Select';
import { KanbanColumnsSkeleton, TasksListSkeleton, TasksPageSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../../auth/store/auth.store';
import { useBoardStore } from '../../boards/store/boards.store';
import type { ProjectMember } from '../../projects/types/project.types';
import { AssignTaskModal } from '../components/AssignTaskModal';
import { fetchAssignableMembers } from '../components/assignable-members';
import { ManageLabelsModal } from '../components/ManageLabelsModal';
import { TaskCard } from '../components/TaskCard';
import { TaskDetailModal } from '../components/TaskDetailModal';
import { TaskFormModal } from '../components/TaskFormModal';
import {
  COLUMN_TYPE_CONFIG,
  PRIORITY_CONFIG,
  formatEstimate,
  formatShortDate,
  getAvatarColor,
  getInitials,
  isTaskOverdue,
} from '../components/task-ui.utils';
import { useTaskStore } from '../store/tasks.store';
import type { Task, TaskPriority } from '../types/task.types';

type TaskViewMode = 'list' | 'columns';
type TaskSortBy = 'position' | 'priority' | 'dueDate' | 'createdAt';

export function TasksPage({
  organizationId: orgIdParam,
  projectId: projectIdParam,
  isPersonal = false,
  myTasksOnly = true,
}: {
  organizationId?: string;
  projectId?: string;
  isPersonal?: boolean;
  myTasksOnly?: boolean;
} = {}) {
  const params = useParams<{ organizationId?: string; projectId: string }>();
  const navigate = useNavigate();

  const currentUserId = useAuthStore((s) => s.user?.id ?? null);
  const isEmbedded = Boolean(orgIdParam && projectIdParam);
  const organizationId = (orgIdParam ?? params.organizationId) ?? '';
  const projectId = (projectIdParam ?? params.projectId) ?? '';
  const isPersonalRoute = isPersonal || (!orgIdParam && !params.organizationId);

  const {
    boards,
    currentBoard,
    fetchBoards,
    loading: boardsLoading,
  } = useBoardStore();

  const {
    tasks,
    labels,
    loading,
    creating,
    moving,
    error,
    fetchTasks,
    createTask,
    moveTask,
    fetchLabels,
    createLabel,
    updateLabel,
    deleteLabel,
    clearError,
  } = useTaskStore();

  const [members, setMembers] = useState<ProjectMember[]>([]);
  const currentMember = members.find((member) => member.userId === currentUserId);
  const canCreate = currentMember
    ? currentMember.role !== 'Viewer' && currentMember.canCreate
    : !isPersonalRoute;
  const canEdit = currentMember
    ? currentMember.role !== 'Viewer' && currentMember.canEdit
    : !isPersonalRoute;
  const canDelete = currentMember
    ? currentMember.role !== 'Viewer' && currentMember.canDelete
    : !isPersonalRoute;
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<TaskViewMode>('list');
  const [sortBy, setSortBy] = useState<TaskSortBy>('position');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [columnFilter, setColumnFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'ALL'>('ALL');
  const [labelFilter, setLabelFilter] = useState<string>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [listPage, setListPage] = useState(1);

  // Modals
  const [createTaskColumnId, setCreateTaskColumnId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [assignTaskId, setAssignTaskId] = useState<string | null>(null);
  const [showCreateLabel, setShowCreateLabel] = useState(false);

  const board = useMemo(() => {
    if (selectedBoardId) {
      return boards.find((b) => b.id === selectedBoardId) ?? currentBoard ?? boards[0] ?? null;
    }
    return currentBoard ?? boards[0] ?? null;
  }, [boards, currentBoard, selectedBoardId]);

  const columns = useMemo(
    () => [...(board?.columns ?? [])].sort((a, b) => a.position - b.position),
    [board?.columns],
  );

  const columnMap = useMemo(
    () => new Map(columns.map((c) => [c.id, c])),
    [columns],
  );

  useEffect(() => {
    if (!projectId) return;
    void fetchBoards(projectId);
    const token = useAuthStore.getState().accessToken;
    void fetchAssignableMembers(projectId, token).then(setMembers);
  }, [projectId, fetchBoards]);

  useEffect(() => {
    if (!projectId || !board?.id) return;
    void fetchTasks(projectId, board.id);
    void fetchLabels(projectId, board.id);
  }, [projectId, board?.id, fetchTasks, fetchLabels]);

  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => clearError(), 6000);
    return () => window.clearTimeout(t);
  }, [error, clearError]);

  const baseTasks = useMemo(() => {
    if (!myTasksOnly) return tasks;
    if (!currentUserId) return [];
    return tasks.filter(
      (task) =>
        task.assignees.some((a) => a.id === currentUserId) ||
        (task.assignees.length === 0 && task.createdById === currentUserId),
    );
  }, [tasks, myTasksOnly, currentUserId]);

  const stats = useMemo(() => {
    let completed = 0;
    let overdue = 0;
    let highOrUrgent = 0;

    baseTasks.forEach((task) => {
      const col = columnMap.get(task.boardColumnId);
      if (col?.type === 'DONE' || task.completedAt) completed += 1;
      if (isTaskOverdue(task, col?.type)) overdue += 1;
      if (task.priority === 'High' || task.priority === 'Urgent') highOrUrgent += 1;
    });

    return {
      total: baseTasks.length,
      completed,
      overdue,
      highOrUrgent,
    };
  }, [baseTasks, columnMap]);

  const filteredAndSortedTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = baseTasks.filter((task) => {
      const col = columnMap.get(task.boardColumnId);
      if (q) {
        const matches =
          task.title.toLowerCase().includes(q) ||
          (task.description ?? '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (columnFilter !== 'ALL' && task.boardColumnId !== columnFilter) return false;
      if (priorityFilter !== 'ALL' && task.priority !== priorityFilter) return false;
      if (labelFilter !== 'ALL' && !task.labels.some((l) => l.id === labelFilter)) return false;
      if (assigneeFilter !== 'ALL' && !task.assignees.some((a) => a.id === assigneeFilter)) {
        return false;
      }
      if (overdueOnly && !isTaskOverdue(task, col?.type)) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'priority') {
        return (
          (PRIORITY_CONFIG[b.priority]?.rank ?? 0) -
          (PRIORITY_CONFIG[a.priority]?.rank ?? 0)
        );
      }
      if (sortBy === 'dueDate') {
        const aTime = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      }
      if (sortBy === 'createdAt') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return a.position - b.position;
    });
  }, [
    baseTasks,
    columnMap,
    searchQuery,
    columnFilter,
    priorityFilter,
    labelFilter,
    assigneeFilter,
    overdueOnly,
    sortBy,
  ]);

  const tasksByColumn = useMemo(() => {
    const map = new Map<string, Task[]>();
    columns.forEach((c) => map.set(c.id, []));
    filteredAndSortedTasks.forEach((t) => {
      const bucket = map.get(t.boardColumnId);
      if (bucket) {
        bucket.push(t);
      } else {
        map.set(t.boardColumnId, [t]);
      }
    });
    return map;
  }, [columns, filteredAndSortedTasks]);

  const LIST_PAGE_SIZE = 10;
  const listTotalPages = Math.max(1, Math.ceil(filteredAndSortedTasks.length / LIST_PAGE_SIZE));
  const currentListPage = Math.min(listPage, listTotalPages);

  useEffect(() => {
    setListPage(1);
  }, [
    board?.id,
    searchQuery,
    columnFilter,
    priorityFilter,
    labelFilter,
    assigneeFilter,
    overdueOnly,
    sortBy,
  ]);

  const paginatedListTasks = useMemo(
    () =>
      filteredAndSortedTasks.slice(
        (currentListPage - 1) * LIST_PAGE_SIZE,
        currentListPage * LIST_PAGE_SIZE,
      ),
    [filteredAndSortedTasks, currentListPage],
  );

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId],
  );

  const assignTargetTask = useMemo(
    () => tasks.find((t) => t.id === assignTaskId) ?? null,
    [tasks, assignTaskId],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    columnFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    labelFilter !== 'ALL' ||
    assigneeFilter !== 'ALL' ||
    overdueOnly;

  const clearFilters = () => {
    setSearchQuery('');
    setColumnFilter('ALL');
    setPriorityFilter('ALL');
    setLabelFilter('ALL');
    setAssigneeFilter('ALL');
    setOverdueOnly(false);
  };

  if (!projectId) {
    return (
      <div className="panel" style={{ maxWidth: 520, display: 'grid', gap: 12, textAlign: 'center', justifyItems: 'center' }}>
        <div className="muted">No project selected.</div>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => navigate(isPersonalRoute ? '/personal/projects' : `/organizations/${organizationId}`)}
        >
          {isPersonalRoute ? 'Back to personal projects' : 'Back to organization'}
        </button>
      </div>
    );
  }

  if ((boardsLoading || loading) && boards.length === 0) {
    return <TasksPageSkeleton />;
  }

  if (!board) {
    return (
      <div className="empty" style={{ maxWidth: 1200, textAlign: 'center', padding: '64px 24px', display: 'grid', gap: 12, justifyItems: 'center' }}>
        <div style={{ fontSize: 40 }}>📋</div>
        <h2 style={{ margin: 0, fontSize: 20, color: '#181A2C' }}>No boards yet</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 420 }}>
          Create a board first to start creating and organizing tasks.
        </p>
        <button
          type="button"
          className="btn-primary"
          onClick={() =>
            navigate(
              isPersonalRoute
                ? `/personal/projects/${projectId}/board`
                : `/organizations/${organizationId}/projects/${projectId}/board`,
            )
          }
        >
          Go to Boards
        </button>
      </div>
    );
  }

  const controlStyle = {
    height: 36,
    padding: '0 10px',
    borderRadius: 8,
    border: '1px solid #DCD7EE',
    background: '#fff',
    fontSize: 13,
    color: '#181A2C',
  } as const;

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 1200,
        display: 'grid',
        gap: 20,
      }}
    >
      {/* Back button row matching ProjectDetailsPage */}
      {!isEmbedded && (
        <div>
          <button
            type="button"
            className="btn-ghost"
            onClick={() =>
              navigate(
                isPersonalRoute
                  ? `/personal/projects/${projectId}`
                  : `/organizations/${organizationId}/projects/${projectId}`,
              )
            }
            style={{ width: 'fit-content', minHeight: 36, padding: '0 12px', fontSize: 13 }}
          >
            &larr; Back to project
          </button>
        </div>
      )}

      {/* Header + summary card */}
      <div
        style={{
          background: '#fff',
          border: '1px solid #E6E2F5',
          borderRadius: 16,
          padding: isEmbedded ? 18 : 24,
          display: 'grid',
          gap: 18,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#6C7090', marginBottom: 4 }}>
              {board.name} / {myTasksOnly ? 'My Tasks' : 'Tasks'}
            </div>
            <h1 style={{ margin: 0, fontSize: isEmbedded ? 22 : 28, lineHeight: 1.2, color: '#181A2C' }}>
              {myTasksOnly ? 'My Tasks' : `${board.name} — Tasks`}
            </h1>
            {myTasksOnly && (
              <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>
                Showing only your assigned or personal tasks on this board. View all team tasks in Boards.
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {boards.length > 1 && (
              <Select
                aria-label="Select board"
                value={board.id}
                onChange={setSelectedBoardId}
                variant="soft"
                menuMinWidth={190}
                options={boards.map((b) => ({
                  value: b.id,
                  label: `${b.name}${b.isDefault ? ' (default)' : ''}`,
                }))}
              />
            )}

            {isEmbedded && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() =>
                  navigate(
                    isPersonalRoute
                      ? `/personal/projects/${projectId}/tasks`
                      : `/organizations/${organizationId}/projects/${projectId}/tasks`,
                  )
                }
                style={{ minHeight: 38, padding: '0 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <ExternalLink size={14} /> Full view
              </button>
            )}

            {/* View switcher */}
            <div
              style={{
                display: 'inline-flex',
                padding: 3,
                borderRadius: 10,
                background: '#ECE8FA',
                border: '1px solid #E6E2F5',
              }}
            >
              <button
                type="button"
                onClick={() => setViewMode('list')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: 0,
                  fontSize: 13,
                  fontWeight: 600,
                  background: viewMode === 'list' ? '#fff' : 'transparent',
                  color: viewMode === 'list' ? '#181A2C' : '#6C7090',
                  boxShadow: viewMode === 'list' ? '0 1px 2px rgba(24, 26, 44,.08)' : 'none',
                }}
              >
                <List size={14} /> List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('columns')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: 0,
                  fontSize: 13,
                  fontWeight: 600,
                  background: viewMode === 'columns' ? '#fff' : 'transparent',
                  color: viewMode === 'columns' ? '#181A2C' : '#6C7090',
                  boxShadow: viewMode === 'columns' ? '0 1px 2px rgba(24, 26, 44,.08)' : 'none',
                }}
              >
                <Columns3 size={14} /> Columns
              </button>
            </div>

            {(canCreate || canEdit || canDelete) && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowCreateLabel(true)}
                style={{ minHeight: 38, padding: '0 14px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Tag size={14} /> Labels ({labels.length})
              </button>
            )}

            {canCreate && (
              <button
              type="button"
              className="btn-primary"
              disabled={creating || columns.length === 0}
              onClick={() => setCreateTaskColumnId(columns[0]?.id ?? null)}
              style={{ minHeight: 38, padding: '0 16px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={15} /> New Task
              </button>
            )}
          </div>
        </div>

        {/* Summary metrics */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
          <div style={{ background: '#FAF9F6', border: '1px solid #E6E2F5', borderRadius: 12, padding: '12px 16px' }}>
            <div className="muted" style={{ fontSize: 12, fontWeight: 500 }}>Total tasks</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#181A2C', marginTop: 4 }}>{stats.total}</div>
          </div>
          <div style={{ background: '#ECFDF5', border: '1px solid #D1FAE5', borderRadius: 12, padding: '12px 16px' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#047857' }}>Completed</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#047857', marginTop: 4 }}>{stats.completed}</div>
          </div>
          <div style={{ background: '#FFFBEB', border: '1px solid #FEF3C7', borderRadius: 12, padding: '12px 16px' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#B45309' }}>High / Urgent</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#B45309', marginTop: 4 }}>{stats.highOrUrgent}</div>
          </div>
          <div
            style={{
              background: stats.overdue > 0 ? '#FEF2F2' : '#FAF9F6',
              border: `1px solid ${stats.overdue > 0 ? '#FECACA' : '#E6E2F5'}`,
              borderRadius: 12,
              padding: '12px 16px',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: stats.overdue > 0 ? '#B91C1C' : '#6C7090' }}>
              Overdue
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: stats.overdue > 0 ? '#DC2626' : '#181A2C', marginTop: 4 }}>
              {stats.overdue}
            </div>
          </div>
        </div>
      </div>

      {/* Dismissible error banner */}
      {error && (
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
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={clearError}
            style={{ border: 0, background: 'none', color: '#B91C1C', display: 'inline-flex' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Main workspace card matching ProjectDetailsPage panel */}
      <div
        style={{
          background: '#fff',
          border: '1px solid #E6E2F5',
          borderRadius: 16,
          padding: isEmbedded ? 18 : 24,
          display: 'grid',
          gap: 16,
        }}
      >
        {/* Filter & sort bar */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
            padding: '10px 12px',
            background: '#FAF9F6',
            border: '1px solid #E6E2F5',
            borderRadius: 12,
          }}
        >
          <div style={{ position: 'relative', minWidth: 200, flex: '1 1 220px', maxWidth: 280 }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#6C7090' }}
            />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              style={{
                ...controlStyle,
                width: '100%',
                padding: '0 10px 0 32px',
              }}
            />
          </div>

          <Select
            aria-label="Filter by column"
            value={columnFilter}
            onChange={setColumnFilter}
            size="sm"
            style={{ minWidth: 130 }}
            options={[
              { value: 'ALL', label: 'All columns' },
              ...columns.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />

          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(val) => setPriorityFilter(val as TaskPriority | 'ALL')}
            size="sm"
            style={{ minWidth: 130 }}
            options={[
              { value: 'ALL', label: 'All priorities' },
              { value: 'Urgent', label: 'Urgent' },
              { value: 'High', label: 'High' },
              { value: 'Medium', label: 'Medium' },
              { value: 'Low', label: 'Low' },
            ]}
          />

          {labels.length > 0 && (
            <Select
              aria-label="Filter by label"
              value={labelFilter}
              onChange={setLabelFilter}
              size="sm"
              style={{ minWidth: 124 }}
              options={[
                { value: 'ALL', label: 'All labels' },
                ...labels.map((l) => ({ value: l.id, label: l.name })),
              ]}
            />
          )}

          {!myTasksOnly && members.length > 0 && (
            <Select
              aria-label="Filter by assignee"
              value={assigneeFilter}
              onChange={setAssigneeFilter}
              size="sm"
              style={{ minWidth: 136 }}
              options={[
                { value: 'ALL', label: 'All assignees' },
                ...members.map((m) => ({ value: m.userId, label: m.user.name })),
              ]}
            />
          )}

          <button
            type="button"
            className={`chip ${overdueOnly ? 'on' : ''}`}
            onClick={() => setOverdueOnly((v) => !v)}
            style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}
          >
            <AlertCircle size={13} /> Overdue
          </button>

          <Select
            aria-label="Sort tasks"
            value={sortBy}
            onChange={(val) => setSortBy(val as TaskSortBy)}
            size="sm"
            style={{ marginLeft: 'auto', minWidth: 168 }}
            options={[
              { value: 'position', label: 'Sort: Board order' },
              { value: 'priority', label: 'Sort: Highest priority' },
              { value: 'dueDate', label: 'Sort: Due date' },
              { value: 'createdAt', label: 'Sort: Newest first' },
            ]}
          />

          {hasActiveFilters && (
            <button
              type="button"
              className="btn-ghost"
              onClick={clearFilters}
              style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}
            >
              Reset
            </button>
          )}
        </div>

        {/* Task List / Columns content */}
        {loading && tasks.length === 0 ? (
          viewMode === 'columns' ? (
            <KanbanColumnsSkeleton columns={columns.length || 4} cardsPerColumn={2} />
          ) : (
            <TasksListSkeleton count={5} />
          )
        ) : filteredAndSortedTasks.length === 0 ? (
          <div className="empty" style={{ textAlign: 'center', padding: '48px 24px', display: 'grid', gap: 10, justifyItems: 'center' }}>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#181A2C' }}>
              {hasActiveFilters ? 'No tasks match your filters' : 'No tasks here yet'}
            </div>
            <div className="muted">
              {hasActiveFilters
                ? 'Try clearing or adjusting your active filters.'
                : myTasksOnly
                  ? 'Create a task or assign one to yourself to track it here.'
                  : 'Create your first task to start tracking progress.'}
            </div>
            {hasActiveFilters ? (
              <button type="button" className="btn-ghost" onClick={clearFilters}>
                Clear filters
              </button>
            ) : canCreate ? (
              <button
                type="button"
                className="btn-primary"
                disabled={columns.length === 0}
                onClick={() => setCreateTaskColumnId(columns[0]?.id ?? null)}
              >
                + Create Task
              </button>
            ) : (
              <div className="muted">You have read-only access to this project.</div>
            )}
          </div>
        ) : viewMode === 'list' ? (
          <div className="list" style={{ gap: 10 }}>
            {paginatedListTasks.map((task) => {
              const col = columnMap.get(task.boardColumnId);
              const priorityMeta = PRIORITY_CONFIG[task.priority] ?? PRIORITY_CONFIG.Medium;
              const overdue = isTaskOverdue(task, col?.type);
              const dueLabel = formatShortDate(task.dueDate);
              const estimateLabel = formatEstimate(task.estimateMinutes);

              return (
                <div
                  key={task.id}
                  className="list-item"
                  onClick={() => setSelectedTaskId(task.id)}
                  style={{
                    cursor: 'pointer',
                    flexWrap: 'wrap',
                    padding: '14px 16px',
                    borderColor: overdue ? '#FECACA' : '#E6E2F5',
                    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                  }}
                >
                  <div style={{ flex: '1 1 320px', minWidth: 0, display: 'grid', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 600, fontSize: 14, color: '#181A2C' }}>
                        {task.title}
                      </span>
                      <span
                        className="t"
                        style={{ background: priorityMeta.bg, color: priorityMeta.color }}
                      >
                        {priorityMeta.label}
                      </span>
                      {task.labels.map((label) => (
                        <span
                          key={label.id}
                          className="t"
                          style={{
                            background: `${label.color}1F`,
                            color: label.color,
                            border: `1px solid ${label.color}40`,
                          }}
                        >
                          {label.name}
                        </span>
                      ))}
                    </div>
                    {task.description && (
                      <div
                        className="muted"
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          maxWidth: 640,
                        }}
                      >
                        {task.description}
                      </div>
                    )}
                  </div>

                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {dueLabel && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 12,
                          fontWeight: overdue ? 600 : 500,
                          color: overdue ? '#DC2626' : '#6C7090',
                          background: overdue ? '#FEF2F2' : '#FAF9F6',
                          padding: '4px 8px',
                          borderRadius: 6,
                          border: `1px solid ${overdue ? '#FECACA' : '#E6E2F5'}`,
                        }}
                      >
                        <Calendar size={12} />
                        {dueLabel}
                      </span>
                    )}
                    {estimateLabel && (
                      <span
                        className="muted"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}
                      >
                        <Clock size={12} />
                        {estimateLabel}
                      </span>
                    )}

                    {task.assignees.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        {task.assignees.slice(0, 3).map((assignee, idx) => (
                          <span
                            key={assignee.id}
                            title={assignee.name}
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: '50%',
                              background: getAvatarColor(assignee.id),
                              color: '#fff',
                              fontSize: 10,
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              border: '2px solid #fff',
                              marginLeft: idx > 0 ? -6 : 0,
                            }}
                          >
                            {getInitials(assignee.name)}
                          </span>
                        ))}
                      </div>
                    )}

                    {canEdit && <button
                      type="button"
                      aria-label={`Assign people to ${task.title}`}
                      onClick={() => setAssignTaskId(task.id)}
                      className="btn-ghost"
                      style={{
                        minHeight: 32,
                        padding: '0 10px',
                        fontSize: 12,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <UserPlus size={12} /> Assign
                    </button>}

                    {canEdit && <Select
                      aria-label={`Move ${task.title} to column`}
                      value={task.boardColumnId}
                      disabled={moving}
                      onChange={(val) =>
                        void moveTask(projectId, board.id, task.id, {
                          boardColumnId: val,
                        })
                      }
                      variant="soft"
                      size="sm"
                      style={{ minHeight: 32, minWidth: 112 }}
                      options={columns.map((c) => ({ value: c.id, label: c.name }))}
                    />}
                  </div>
                </div>
              );
            })}
            <div style={{ paddingTop: 6 }}>
              <Pagination
                showWhenSinglePage
                page={currentListPage}
                totalPages={listTotalPages}
                total={filteredAndSortedTasks.length}
                pageSize={LIST_PAGE_SIZE}
                onPageChange={setListPage}
              />
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8, alignItems: 'stretch' }}>
            {columns.map((column) => {
              const columnTasks = tasksByColumn.get(column.id) ?? [];
              const typeMeta = COLUMN_TYPE_CONFIG[column.type] ?? COLUMN_TYPE_CONFIG.CUSTOM;

              return (
                <section
                  key={column.id}
                  className="col"
                  style={{ minWidth: 220, flex: '1 1 220px', border: '1px solid #E6E2F5' }}
                >
                  <div
                    style={{
                      height: 4,
                      borderRadius: 999,
                      background: column.color || typeMeta.color,
                      margin: '0 2px',
                    }}
                  />
                  <div className="ch" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <strong
                        style={{
                          fontSize: 14,
                          fontWeight: 700,
                          color: '#181A2C',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {column.name}
                      </strong>
                      <span>{columnTasks.length}</span>
                    </div>
                    <div
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: typeMeta.bg,
                        color: typeMeta.color,
                        flexShrink: 0,
                      }}
                    >
                      {typeMeta.label}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 140, flex: 1 }}>
                    {columnTasks.length === 0 ? (
                      <div
                        style={{
                          border: '1px dashed #D6D3CB',
                          borderRadius: 12,
                          padding: '22px 12px',
                          textAlign: 'center',
                          color: '#8C8F9F',
                          fontSize: 12,
                        }}
                      >
                        No tasks in {column.name}
                      </div>
                    ) : (
                      columnTasks.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          columnType={column.type}
                          onClick={() => setSelectedTaskId(task.id)}
                          onAssignClick={canEdit ? () => setAssignTaskId(task.id) : undefined}
                        />
                      ))
                    )}
                  </div>

                  {canCreate && <button
                    type="button"
                    className="add"
                    onClick={() => setCreateTaskColumnId(column.id)}
                    style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                  >
                    <Plus size={15} /> Add task
                  </button>}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Create task modal */}
      {canCreate && <TaskFormModal
        open={createTaskColumnId !== null}
        onClose={() => setCreateTaskColumnId(null)}
        columns={columns}
        defaultColumnId={createTaskColumnId}
        defaultAssigneeIds={myTasksOnly && currentUserId ? [currentUserId] : undefined}
        labels={labels}
        members={members}
        creating={creating}
        onSubmit={async (input) => {
          const created = await createTask(projectId, board.id, input);
          if (created) setCreateTaskColumnId(null);
        }}
      />}

      {/* Task detail/edit modal */}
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
        canEdit={canEdit}
        canDelete={canDelete}
      />

      {/* Quick Assign Modal */}
      {canEdit && <AssignTaskModal
        task={assignTargetTask}
        onClose={() => setAssignTaskId(null)}
        projectId={projectId}
        boardId={board.id}
        members={members}
      />}

      {/* Manage labels modal */}
      <ManageLabelsModal
        open={showCreateLabel}
        onClose={() => setShowCreateLabel(false)}
        labels={labels}
        creating={creating}
        canCreate={canCreate}
        onCreateLabel={async (input) => {
          await createLabel(projectId, board.id, input);
        }}
        onUpdateLabel={canEdit ? async (labelId, input) => {
          await updateLabel(projectId, board.id, labelId, input);
        } : undefined}
        onDeleteLabel={canDelete ? async (labelId) => {
          await deleteLabel(projectId, board.id, labelId);
        } : undefined}
      />
    </div>
  );
}
