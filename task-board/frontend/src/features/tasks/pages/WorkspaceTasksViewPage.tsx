import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckSquare, Plus, Search } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Pagination } from '../../../components/ui/Pagination';
import { Select } from '../../../components/ui/Select';
import { WorkspaceTasksSkeleton } from '../../../components/ui/Skeleton';
import { runSummarySwr, useSummaryCacheStore } from '../../../lib/swr-cache';
import { toast } from '../../../store/toast.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { boardsApi } from '../../boards/api/boards.api';
import type { BoardColumnType, BoardWithColumns } from '../../boards/types/board.types';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { projectApi } from '../../projects/api/project.api';
import type { Project } from '../../projects/types/project.types';
import { tasksApi } from '../api/tasks.api';
import {
  COLUMN_TYPE_CONFIG,
  PRIORITY_CONFIG,
  formatShortDate,
  getTaskBoardPath,
  isTaskOverdue,
} from '../components/task-ui.utils';
import type { MyTaskItem, TaskPaginationMeta, TaskPriority } from '../types/task.types';

interface WorkspaceTasksViewPageProps {
  scope: 'organization' | 'personal';
}

export function WorkspaceTasksViewPage({ scope }: WorkspaceTasksViewPageProps) {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.accessToken);
  const {
    personalWorkspace,
    memberships,
    selectedOrganizationId,
    fetchWorkspaces,
  } = useOrganizationStore();

  const activeMembership =
    memberships.find((m) => m.organization.id === selectedOrganizationId) ?? memberships[0] ?? null;
  const activeOrgId = activeMembership?.organization.id;

  const [tasks, setTasks] = useState<MyTaskItem[]>([]);
  const [serverMeta, setServerMeta] = useState<TaskPaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState<TaskPriority | 'ALL'>('ALL');
  const [status, setStatus] = useState<BoardColumnType | 'ALL'>('ALL');
  const [page, setPage] = useState(1);

  // Create personal task modal state
  const [showCreate, setShowCreate] = useState(false);
  const [personalProjects, setPersonalProjects] = useState<Project[]>([]);
  const [boards, setBoards] = useState<BoardWithColumns[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedBoardId, setSelectedBoardId] = useState('');
  const [selectedColumnId, setSelectedColumnId] = useState('');
  const [newProjectName, setNewProjectName] = useState('Personal To-Do');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('Medium');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const PAGE_SIZE = 7;

  const loadTasks = useCallback(async () => {
    const filter =
      scope === 'personal'
        ? {
            workspaceType: 'PERSONAL' as const,
            page,
            limit: PAGE_SIZE,
            search: search.trim() || undefined,
            priority: priority !== 'ALL' ? priority : undefined,
            status: status !== 'ALL' ? status : undefined,
          }
        : activeOrgId
          ? {
              organizationId: activeOrgId,
              workspaceType: 'ORGANIZATION' as const,
              page,
              limit: PAGE_SIZE,
              search: search.trim() || undefined,
              priority: priority !== 'ALL' ? priority : undefined,
              status: status !== 'ALL' ? status : undefined,
            }
          : {
              workspaceType: 'ORGANIZATION' as const,
              page,
              limit: PAGE_SIZE,
              search: search.trim() || undefined,
              priority: priority !== 'ALL' ? priority : undefined,
              status: status !== 'ALL' ? status : undefined,
            };
    return tasksApi.listMyPaged(token, filter);
  }, [token, scope, activeOrgId, page, search, priority, status]);

  const tasksCacheKey = `tasks-view:${token ?? 'anon'}:${scope}:${activeOrgId ?? 'ALL'}:${page}:${search.trim()}:${priority}:${status}`;

  useEffect(() => {
    let cancelled = false;
    setError(null);
    runSummarySwr<{ data: MyTaskItem[]; pagination: TaskPaginationMeta }>(
      tasksCacheKey,
      loadTasks,
      {
        isCancelled: () => cancelled,
        onData: (res) => {
          setTasks(res.data);
          setServerMeta(res.pagination);
          setHasLoaded(true);
        },
        onLoadingChange: (isLoading) => setLoading(isLoading),
        onError: (err) => {
          setError(err instanceof Error ? err.message : 'Failed to load tasks');
          setHasLoaded(true);
        },
      },
    );

    return () => {
      cancelled = true;
    };
  }, [tasksCacheKey, loadTasks]);

  const loadBoardsForProject = useCallback(
    async (projectId: string) => {
      const projBoards = await boardsApi.list(projectId, token);
      setBoards(projBoards);
      const preferredBoard = projBoards.find((b) => b.isDefault) ?? projBoards[0] ?? null;
      setSelectedBoardId(preferredBoard?.id ?? '');
      const cols = preferredBoard?.columns ?? [];
      const todoCol = cols.find((c) => c.type === 'TODO') ?? cols[0] ?? null;
      setSelectedColumnId(todoCol?.id ?? '');
    },
    [token],
  );

  async function openCreateModal() {
    setCreateError(null);
    setTaskTitle('');
    setTaskDescription('');
    setTaskPriority('Medium');
    setTaskDueDate('');
    setNewProjectName('Personal To-Do');
    setShowCreate(true);
    setLoadingTargets(true);

    try {
      let wsId = personalWorkspace?.id;
      if (!wsId) {
        await fetchWorkspaces();
        wsId = useOrganizationStore.getState().personalWorkspace?.id;
      }
      if (!wsId) {
        setPersonalProjects([]);
        setBoards([]);
        setSelectedProjectId('');
        setSelectedBoardId('');
        setSelectedColumnId('');
        return;
      }

      const projRes = await projectApi.list(wsId, { page: 1, limit: 100 }, token);
      setPersonalProjects(projRes.data);
      const firstProj = projRes.data[0] ?? null;
      if (firstProj) {
        setSelectedProjectId(firstProj.id);
        await loadBoardsForProject(firstProj.id);
      } else {
        setSelectedProjectId('');
        setBoards([]);
        setSelectedBoardId('');
        setSelectedColumnId('');
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to load personal projects');
    } finally {
      setLoadingTargets(false);
    }
  }

  async function handleProjectChange(nextProjectId: string) {
    setSelectedProjectId(nextProjectId);
    setCreateError(null);
    try {
      await loadBoardsForProject(nextProjectId);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to load project boards');
    }
  }

  function handleBoardChange(nextBoardId: string) {
    setSelectedBoardId(nextBoardId);
    const board = boards.find((b) => b.id === nextBoardId) ?? null;
    const cols = board?.columns ?? [];
    const todoCol = cols.find((c) => c.type === 'TODO') ?? cols[0] ?? null;
    setSelectedColumnId(todoCol?.id ?? '');
  }

  async function handleCreatePersonalTask(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = taskTitle.trim();
    if (!trimmedTitle) return;

    setCreateError(null);
    setCreatingTask(true);

    try {
      let targetProjectId = selectedProjectId;
      let targetBoardId = selectedBoardId;
      let targetColumnId = selectedColumnId;

      // Auto-create an initial personal project when user has none yet
      if (!targetProjectId) {
        const wsId = personalWorkspace?.id ?? useOrganizationStore.getState().personalWorkspace?.id;
        if (!wsId) {
          throw new Error('Personal workspace is unavailable');
        }
        const projectName = newProjectName.trim() || 'Personal To-Do';
        const createdProject = await projectApi.create(
          wsId,
          { name: projectName, status: 'Active', priority: 'Medium' },
          token,
        );
        targetProjectId = createdProject.id;
        const projBoards = await boardsApi.list(createdProject.id, token);
        const defaultBoard = projBoards.find((b) => b.isDefault) ?? projBoards[0];
        if (!defaultBoard) {
          throw new Error('Default board could not be initialized for the new project');
        }
        targetBoardId = defaultBoard.id;
        const defaultCol =
          defaultBoard.columns.find((c) => c.type === 'TODO') ?? defaultBoard.columns[0];
        if (!defaultCol) {
          throw new Error('No board column available to create task');
        }
        targetColumnId = defaultCol.id;
      }

      if (!targetBoardId || !targetColumnId) {
        throw new Error('Select a board and column to create this task');
      }

      const created = await tasksApi.create(
        targetProjectId,
        targetBoardId,
        {
          title: trimmedTitle,
          description: taskDescription.trim() || undefined,
          boardColumnId: targetColumnId,
          priority: taskPriority,
          dueDate: taskDueDate || undefined,
        },
        token,
      );

      useSummaryCacheStore.getState().invalidateAll();
      toast.success('Personal task created', created.title);
      setShowCreate(false);
      const refreshed = await loadTasks();
      useSummaryCacheStore.getState().setEntry(tasksCacheKey, refreshed);
      setTasks(refreshed.data);
      setServerMeta(refreshed.pagination);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create personal task';
      setCreateError(msg);
      toast.error('Failed to create task', msg);
    } finally {
      setCreatingTask(false);
    }
  }

  const activeBoard = boards.find((b) => b.id === selectedBoardId) ?? null;
  const activeColumns = activeBoard?.columns ?? [];

  const filtered = useMemo(() => {
    if (serverMeta) return tasks;
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (priority !== 'ALL' && t.priority !== priority) return false;
      if (status !== 'ALL' && t.columnType !== status) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q) ||
        t.boardName.toLowerCase().includes(q)
      );
    });
  }, [tasks, serverMeta, search, priority, status]);

  const totalCount = serverMeta ? serverMeta.total : filtered.length;
  const totalPages = serverMeta
    ? serverMeta.totalPages
    : Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = serverMeta ? serverMeta.page : Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [search, priority, status, scope, activeOrgId]);

  const paginatedTasks = useMemo(
    () =>
      serverMeta
        ? filtered
        : filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, serverMeta, currentPage],
  );

  if (loading && !hasLoaded) {
    return <WorkspaceTasksSkeleton />;
  }

  return (
    <div className="tb-projects-shell">
      <div className="tb-dash-hero" style={{ padding: '16px 22px' }}>
        <div>
          <span className="landing-pill" style={{ fontSize: 11, padding: '3px 10px', marginBottom: 8 }}>
            {scope === 'personal' ? 'Personal Workspace' : activeMembership?.organization.name ?? 'Organization'}
          </span>
          <h1 className="title" style={{ margin: 0, fontWeight: 800, fontSize: 26, letterSpacing: '-0.03em' }}>
            {scope === 'personal' ? 'Personal Tasks' : 'My Tasks'}
          </h1>
          <div className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>
            {scope === 'personal'
              ? 'All tasks across your private personal projects.'
              : 'Tasks across projects in your active organization.'}
          </div>
        </div>

        {scope === 'personal' && (
          <button
            type="button"
            className="btn-primary"
            onClick={() => void openCreateModal()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 38, padding: '0 16px' }}
          >
            <Plus size={15} />
            New task
          </button>
        )}
      </div>

      <section className="tb-projects-panel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <span className="tb-icon-chip" aria-hidden="true">
              <CheckSquare size={17} />
            </span>
            <div>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: '#181A2C' }}>
                {scope === 'personal' ? 'Task List' : 'Assigned & Workspace Tasks'}
              </h2>
              <div style={{ fontSize: 12.5, color: '#6C7090', marginTop: 2 }}>
                {totalCount} task{totalCount === 1 ? '' : 's'} · {PAGE_SIZE} per page
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', minWidth: 220 }}>
              <Search
                size={15}
                style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#6C7090' }}
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                className="tb-control"
                style={{ padding: '8px 12px 8px 34px', fontSize: 13 }}
              />
            </div>
            <Select
              aria-label="Filter priority"
              value={priority}
              onChange={(val) => setPriority(val as TaskPriority | 'ALL')}
              size="sm"
              style={{ minWidth: 134 }}
              options={[
                { value: 'ALL', label: 'All priorities' },
                { value: 'Urgent', label: 'Urgent' },
                { value: 'High', label: 'High' },
                { value: 'Medium', label: 'Medium' },
                { value: 'Low', label: 'Low' },
              ]}
            />
            <Select
              aria-label="Filter stage"
              value={status}
              onChange={(val) => setStatus(val as BoardColumnType | 'ALL')}
              size="sm"
              style={{ minWidth: 128 }}
              options={[
                { value: 'ALL', label: 'All stages' },
                { value: 'TODO', label: 'To Do' },
                { value: 'IN_PROGRESS', label: 'In Progress' },
                { value: 'REVIEW', label: 'Review' },
                { value: 'DONE', label: 'Done' },
              ]}
            />
          </div>
        </div>

        {error && <div style={{ color: '#B91C1C', fontSize: 14 }}>{error}</div>}

        {filtered.length === 0 ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              padding: '28px 16px',
              color: '#6C7090',
              fontSize: 14,
              border: '1.5px dashed #DCD7EE',
              borderRadius: 16,
              background: '#FCFBFF',
              textAlign: 'center',
            }}
          >
            <span>No tasks found in this workspace.</span>
            {scope === 'personal' && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => void openCreateModal()}
                style={{ minHeight: 36, padding: '0 14px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={15} /> Create your first task
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
            {paginatedTasks.map((task) => {
              const p = PRIORITY_CONFIG[task.priority];
              const c = COLUMN_TYPE_CONFIG[task.columnType];
              const overdue = isTaskOverdue(task, task.columnType);
              return (
                <button
                  key={task.id}
                  type="button"
                  className="tb-dash-task-row"
                  onClick={() => navigate(getTaskBoardPath(task))}
                  style={{ padding: '11px 15px' }}
                >
                  <div style={{ display: 'grid', gap: 3, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, color: '#181A2C' }}>{task.title}</div>
                    <div style={{ fontSize: 12, color: '#6C7090' }}>
                      {task.projectName} · {task.boardName}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: c.bg,
                        color: c.color,
                      }}
                    >
                      {task.columnName}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: p.bg,
                        color: p.color,
                      }}
                    >
                      {p.label}
                    </span>
                    {task.dueDate && (
                      <span style={{ fontSize: 12, fontWeight: 600, color: overdue ? '#DC2626' : '#6C7090' }}>
                        {formatShortDate(task.dueDate)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="tb-projects-footer">
          <Pagination
            showWhenSinglePage
            page={currentPage}
            totalPages={totalPages}
            total={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      </section>

      <Modal
        open={showCreate}
        title="Create personal task"
        onClose={() => {
          if (!creatingTask) setShowCreate(false);
        }}
      >
        <form onSubmit={handleCreatePersonalTask} style={{ display: 'grid', gap: 14 }}>
          {loadingTargets ? (
            <div style={{ fontSize: 13, color: '#6C7090' }}>Loading your personal projects...</div>
          ) : personalProjects.length === 0 ? (
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>
                Personal project (auto-created for your first task)
              </span>
              <input
                aria-label="New personal project name"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                required
                minLength={2}
                maxLength={100}
                style={{ border: '1px solid #DCD7EE', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
              />
            </label>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Project</span>
                <Select
                  aria-label="Personal project"
                  value={selectedProjectId}
                  onChange={(val) => void handleProjectChange(val)}
                  fullWidth
                  options={personalProjects.map((proj) => ({
                    value: proj.id,
                    label: proj.name,
                  }))}
                />
              </label>

              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Board</span>
                <Select
                  aria-label="Personal board"
                  value={selectedBoardId}
                  onChange={handleBoardChange}
                  fullWidth
                  options={boards.map((board) => ({
                    value: board.id,
                    label: board.name,
                  }))}
                />
              </label>

              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Column</span>
                <Select
                  aria-label="Board column"
                  value={selectedColumnId}
                  onChange={setSelectedColumnId}
                  fullWidth
                  options={activeColumns.map((col) => ({
                    value: col.id,
                    label: col.name,
                  }))}
                />
              </label>
            </div>
          )}

          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Title</span>
            <input
              aria-label="Task title"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="What do you want to get done?"
              required
              minLength={1}
              maxLength={200}
              autoFocus
              style={{ border: '1px solid #DCD7EE', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
            />
          </label>

          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>
              Description (optional)
            </span>
            <textarea
              aria-label="Task description"
              value={taskDescription}
              onChange={(e) => setTaskDescription(e.target.value)}
              placeholder="Notes or details..."
              rows={3}
              style={{ border: '1px solid #DCD7EE', borderRadius: 10, padding: '10px 12px', fontSize: 14, resize: 'vertical' }}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Priority</span>
              <Select
                aria-label="Task priority"
                value={taskPriority}
                onChange={(val) => setTaskPriority(val as TaskPriority)}
                fullWidth
                options={[
                  { value: 'Low', label: 'Low' },
                  { value: 'Medium', label: 'Medium' },
                  { value: 'High', label: 'High' },
                  { value: 'Urgent', label: 'Urgent' },
                ]}
              />
            </label>

            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Due date</span>
              <input
                type="date"
                aria-label="Due date"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                style={{ border: '1px solid #DCD7EE', borderRadius: 10, padding: '8px 10px', fontSize: 13 }}
              />
            </label>
          </div>

          {createError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{createError}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn-ghost"
              disabled={creatingTask}
              onClick={() => setShowCreate(false)}
              style={{ minHeight: 38, padding: '0 14px' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={creatingTask || loadingTargets || !taskTitle.trim()}
              style={{ minHeight: 38, padding: '0 16px', opacity: creatingTask ? 0.7 : 1 }}
            >
              {creatingTask ? 'Creating...' : 'Create task'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
