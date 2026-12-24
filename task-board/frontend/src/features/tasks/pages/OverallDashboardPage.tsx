import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  FolderKanban,
  Search,
  Share2,
  Sparkles,
  User,
} from 'lucide-react';
import { Pagination, paginateItems } from '../../../components/ui/Pagination';
import { OverallDashboardSkeleton } from '../../../components/ui/Skeleton';
import { runSummarySwr } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { projectApi } from '../../projects/api/project.api';
import type { SharedProjectItem } from '../../projects/types/project.types';
import { tasksApi } from '../api/tasks.api';
import {
  COLUMN_TYPE_CONFIG,
  PRIORITY_CONFIG,
  formatShortDate,
  getTaskBoardPath,
  isTaskOverdue,
} from '../components/task-ui.utils';
import type { DashboardOverviewResponse, MyTaskItem } from '../types/task.types';
import type { BoardColumnType } from '../../boards/types/board.types';

const EMPTY_OVERVIEW: DashboardOverviewResponse = {
  organizations: [],
  projects: [],
  boards: [],
  tasks: [],
};

type ActivityScope = 'ALL' | 'ORGANIZATION' | 'PERSONAL';

const ORG_ACTIVITY_PAGE_SIZE = 5;
const ACTIVITY_PAGE_SIZE = 10;

function ProgressBar({ completed, total, color }: { completed: number; total: number; color: string }) {
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#6A6E85' }}>
        <span>Completion</span>
        <strong style={{ color: '#1B1D2A' }}>
          {completed}/{total} ({pct}%)
        </strong>
      </div>
      <div style={{ height: 8, borderRadius: 999, background: '#EFEDE8', overflow: 'hidden' }}>
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: color,
            borderRadius: 999,
            transition: 'width 0.25s ease',
          }}
        />
      </div>
    </div>
  );
}

export function OverallDashboardPage() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const setSelectedOrganizationId = useOrganizationStore((s) => s.setSelectedOrganizationId);

  const [overview, setOverview] = useState<DashboardOverviewResponse>(EMPTY_OVERVIEW);
  const [sharedCount, setSharedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [scope, setScope] = useState<ActivityScope>('ALL');
  const [stageFilter, setStageFilter] = useState<BoardColumnType | 'ALL'>('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [orgPage, setOrgPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);

  useEffect(() => {
    setActivityPage(1);
  }, [scope, stageFilter, overdueOnly, search]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    const trimmedSearch = search.trim() || undefined;
    const cacheKey = `overall-dashboard:${token ?? 'anon'}:${scope}:${stageFilter}:${overdueOnly}:${trimmedSearch ?? ''}:${activityPage}`;
    runSummarySwr<{ dash: DashboardOverviewResponse; sharedTotal: number }>(
      cacheKey,
      async () => {
        const [dash, shared] = await Promise.all([
          tasksApi.dashboard(token, {
            taskPage: activityPage,
            taskLimit: ACTIVITY_PAGE_SIZE,
            workspaceType: scope !== 'ALL' ? scope : undefined,
            stageFilter: stageFilter !== 'ALL' ? stageFilter : undefined,
            overdueOnly: overdueOnly || undefined,
            search: trimmedSearch,
          }),
          projectApi
            .listShared(token, { page: 1, limit: 1 })
            .catch(() => ({ data: [] as SharedProjectItem[] })),
        ]);
        const sharedTotal =
          'pagination' in shared && shared.pagination
            ? shared.pagination.total
            : shared.data.length;
        return { dash, sharedTotal };
      },
      {
        isCancelled: () => cancelled,
        onData: ({ dash, sharedTotal }) => {
          setOverview(dash);
          setSharedCount(sharedTotal);
          setHasLoaded(true);
        },
        onLoadingChange: (isLoading) => setLoading(isLoading),
        onError: (err) => {
          setError(err instanceof Error ? err.message : 'Failed to load overall dashboard');
          setHasLoaded(true);
        },
      },
    );
    return () => {
      cancelled = true;
    };
  }, [token, scope, stageFilter, overdueOnly, search, activityPage]);

  const orgWorkspaces = useMemo(
    () => overview.organizations.filter((o) => o.workspaceType !== 'PERSONAL'),
    [overview.organizations],
  );
  const personalWorkspace = useMemo(
    () => overview.organizations.find((o) => o.workspaceType === 'PERSONAL') ?? null,
    [overview.organizations],
  );

  const orgProjects = useMemo(
    () => overview.projects.filter((p) => p.workspaceType !== 'PERSONAL'),
    [overview.projects],
  );
  const personalProjects = useMemo(
    () => overview.projects.filter((p) => p.workspaceType === 'PERSONAL'),
    [overview.projects],
  );

  const orgTasks = useMemo(
    () => overview.tasks.filter((t) => t.workspaceType !== 'PERSONAL'),
    [overview.tasks],
  );
  const personalTasks = useMemo(
    () => overview.tasks.filter((t) => t.workspaceType === 'PERSONAL'),
    [overview.tasks],
  );

  const orgTotal = overview.taskStats?.orgTotal ?? orgTasks.length;
  const orgCompleted = useMemo(
    () =>
      overview.taskStats?.orgCompleted ??
      orgTasks.filter((t) => t.columnType === 'DONE').length,
    [overview.taskStats?.orgCompleted, orgTasks],
  );
  const personalTotal = overview.taskStats?.personalTotal ?? personalTasks.length;
  const personalCompleted = useMemo(
    () =>
      overview.taskStats?.personalCompleted ??
      personalTasks.filter((t) => t.columnType === 'DONE').length,
    [overview.taskStats?.personalCompleted, personalTasks],
  );

  const totalTasks = overview.taskStats?.total ?? overview.tasks.length;
  const totalCompleted = overview.taskStats?.completed ?? orgCompleted + personalCompleted;
  const totalOverdue = useMemo(
    () =>
      overview.taskStats?.overdue ??
      overview.tasks.filter((t) => isTaskOverdue(t, t.columnType)).length,
    [overview.taskStats?.overdue, overview.tasks],
  );
  const totalDueSoon = useMemo(() => {
    if (overview.taskStats) return overview.taskStats.dueSoon;
    const now = Date.now();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    return overview.tasks.filter((t) => {
      if (t.columnType === 'DONE' || !t.dueDate) return false;
      const due = new Date(t.dueDate).getTime();
      return due >= now && due <= now + threeDaysMs;
    }).length;
  }, [overview.taskStats, overview.tasks]);

  const activityTasks = useMemo<MyTaskItem[]>(() => {
    if (overview.tasksPagination) {
      return overview.tasks;
    }
    const q = search.trim().toLowerCase();
    return [...overview.tasks]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .filter((t) => {
        if (scope === 'ORGANIZATION' && t.workspaceType === 'PERSONAL') return false;
        if (scope === 'PERSONAL' && t.workspaceType !== 'PERSONAL') return false;
        if (stageFilter !== 'ALL' && t.columnType !== stageFilter) return false;
        if (overdueOnly && !isTaskOverdue(t, t.columnType)) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.projectName.toLowerCase().includes(q) ||
          t.organizationName.toLowerCase().includes(q) ||
          t.boardName.toLowerCase().includes(q)
        );
      });
  }, [overview.tasks, overview.tasksPagination, scope, stageFilter, overdueOnly, search]);

  const orgPaged = useMemo(
    () =>
      overview.organizationsPagination
        ? {
            items: orgWorkspaces,
            page: overview.organizationsPagination.page,
            totalPages: overview.organizationsPagination.totalPages,
            total: overview.organizationsPagination.total,
          }
        : paginateItems(orgWorkspaces, orgPage, ORG_ACTIVITY_PAGE_SIZE),
    [orgWorkspaces, orgPage, overview.organizationsPagination],
  );
  const activityPaged = useMemo(
    () =>
      overview.tasksPagination
        ? {
            items: activityTasks,
            page: overview.tasksPagination.page,
            totalPages: overview.tasksPagination.totalPages,
            total: overview.tasksPagination.total,
          }
        : paginateItems(activityTasks, activityPage, ACTIVITY_PAGE_SIZE),
    [activityTasks, activityPage, overview.tasksPagination],
  );

  if (loading && !hasLoaded) {
    return <OverallDashboardSkeleton />;
  }

  if (error) {
    return (
      <div style={{ padding: 24, color: '#B91C1C' }}>
        {error}
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 20, maxWidth: 1320 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="crumb" style={{ textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 11 }}>
            Unified Overview
          </div>
          <h1 className="title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Activity size={25} color="#4F46E5" />
            Overall Dashboard
          </h1>
          <div className="muted" style={{ marginTop: 4 }}>
            {user ? `Combined activity for ${user.name} ` : 'Combined activity '}
            across all Organization teams and your Personal workspace.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link
            to="/ai"
            className="btn-ghost"
            style={{
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Sparkles size={15} />
            AI Assistant
          </Link>
          <Link to="/my-space" className="chip" style={{ textDecoration: 'none', fontWeight: 600 }}>
            My Space
          </Link>
          <Link to="/personal/projects" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FolderKanban size={15} />
            Personal Projects
          </Link>
        </div>
      </div>

      {/* Global KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12 }}>
        <div className="panel" style={{ padding: 16, display: 'grid', gap: 4 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#6A6E85' }}>Organizations</div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{orgWorkspaces.length}</div>
          <div style={{ fontSize: 12, color: '#6A6E85' }}>+ 1 Personal space</div>
        </div>
        <div className="panel" style={{ padding: 16, display: 'grid', gap: 4 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#6A6E85' }}>Total Projects</div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>
            {orgProjects.length + personalProjects.length + sharedCount}
          </div>
          <div style={{ fontSize: 12, color: '#6A6E85' }}>
            {orgProjects.length} org · {personalProjects.length} private · {sharedCount} shared
          </div>
        </div>
        <div className="panel" style={{ padding: 16, display: 'grid', gap: 4 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#6A6E85' }}>Total Tasks</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#4F46E5' }}>{totalTasks}</div>
          <div style={{ fontSize: 12, color: '#6A6E85' }}>
            {totalCompleted} done · {totalTasks - totalCompleted} open
          </div>
        </div>
        <div className="panel" style={{ padding: 16, display: 'grid', gap: 4 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#6A6E85' }}>Due Soon (3d)</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#B45309' }}>{totalDueSoon}</div>
          <div style={{ fontSize: 12, color: '#6A6E85' }}>Upcoming deadlines</div>
        </div>
        <div className="panel" style={{ padding: 16, display: 'grid', gap: 4 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#6A6E85' }}>Overdue</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: totalOverdue > 0 ? '#B91C1C' : '#166534' }}>
            {totalOverdue}
          </div>
          <div style={{ fontSize: 12, color: '#6A6E85' }}>Requires attention</div>
        </div>
      </div>

      {/* Two-Area Breakdown Grid: Organization vs Personal */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
          gap: 18,
          alignItems: 'start',
        }}
      >
        {/* Organization Activity Card */}
        <section aria-label="Organization activity" className="panel" style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 17 }}>
              <Building2 size={18} color="#4F46E5" />
              Organization Activity
            </div>
            <span className="pill">{orgPaged.total} joined</span>
          </div>

          <ProgressBar completed={orgCompleted} total={orgTotal} color="#4F46E5" />

          {orgWorkspaces.length === 0 ? (
            <div style={{ fontSize: 13, color: '#6A6E85', padding: '8px 0' }}>
              No organizations joined yet. Check <Link to="/invitations" style={{ color: '#4F46E5', fontWeight: 600 }}>Invitations</Link> or create an organization from the sidebar.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {orgPaged.items.map((org) => (
                <button
                  key={org.id}
                  type="button"
                  onClick={() => {
                    setSelectedOrganizationId(org.id);
                    navigate('/board');
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid #E7E5DF',
                    background: '#FAF9F7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#1B1D2A' }}>{org.name}</div>
                    <div style={{ fontSize: 12, color: '#6A6E85' }}>
                      {org.projectCount} projects · {org.boardCount} boards · {org.taskCount} tasks
                    </div>
                  </div>
                  <span className="pill">{org.role}</span>
                </button>
              ))}
              <Pagination
                compact
                showWhenSinglePage
                page={orgPaged.page}
                totalPages={orgPaged.totalPages}
                total={orgPaged.total}
                pageSize={ORG_ACTIVITY_PAGE_SIZE}
                onPageChange={setOrgPage}
              />
            </div>
          )}
        </section>

        {/* Personal Activity Card */}
        <section aria-label="Personal activity" className="panel" style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 17 }}>
              <User size={18} color="#0D9488" />
              Personal Activity
            </div>
            <span className="pill" style={{ background: '#CCFBF1', color: '#0F766E' }}>
              {personalWorkspace?.name ?? 'My Space'}
            </span>
          </div>

          <ProgressBar completed={personalCompleted} total={personalTotal} color="#0D9488" />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <div style={{ background: '#FAF9F7', borderRadius: 10, padding: 10, border: '1px solid #E7E5DF' }}>
              <div style={{ fontSize: 11, color: '#6A6E85', fontWeight: 600 }}>Private Projects</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{personalProjects.length}</div>
            </div>
            <div style={{ background: '#FAF9F7', borderRadius: 10, padding: 10, border: '1px solid #E7E5DF' }}>
              <div style={{ fontSize: 11, color: '#6A6E85', fontWeight: 600 }}>Private Tasks</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{personalTotal}</div>
            </div>
            <div style={{ background: '#FAF9F7', borderRadius: 10, padding: 10, border: '1px solid #E7E5DF' }}>
              <div style={{ fontSize: 11, color: '#6A6E85', fontWeight: 600 }}>Shared With Me</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{sharedCount}</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to="/my-space" className="chip" style={{ textDecoration: 'none', fontWeight: 600 }}>
              Open My Space
            </Link>
            <Link to="/personal/tasks" className="chip" style={{ textDecoration: 'none' }}>
              Personal Tasks
            </Link>
            <Link to="/shared-with-me" className="chip" style={{ textDecoration: 'none' }}>
              <Share2 size={13} />
              Shared ({sharedCount})
            </Link>
          </div>
        </section>
      </div>

      {/* Unified Recent Activity Feed */}
      <section className="panel" style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={18} color="#4F46E5" />
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
              All Workspace Activity ({activityPaged.total})
            </h2>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', minWidth: 210 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#6A6E85' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter activity..."
                style={{
                  width: '100%',
                  padding: '7px 10px 7px 30px',
                  borderRadius: 10,
                  border: '1px solid #DDDBD3',
                  fontSize: 13,
                }}
              />
            </div>

            <button
              type="button"
              className={`chip ${scope === 'ALL' ? 'on' : ''}`}
              onClick={() => setScope('ALL')}
            >
              All
            </button>
            <button
              type="button"
              className={`chip ${scope === 'ORGANIZATION' ? 'on' : ''}`}
              onClick={() => setScope('ORGANIZATION')}
            >
              Organization ({orgTotal})
            </button>
            <button
              type="button"
              className={`chip ${scope === 'PERSONAL' ? 'on' : ''}`}
              onClick={() => setScope('PERSONAL')}
            >
              Personal ({personalTotal})
            </button>

            <select
              aria-label="Filter activity stage"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value as BoardColumnType | 'ALL')}
              style={{ padding: '7px 10px', borderRadius: 10, border: '1px solid #DDDBD3', fontSize: 13, background: '#fff' }}
            >
              <option value="ALL">All stages</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="REVIEW">Review</option>
              <option value="DONE">Done</option>
            </select>

            <button
              type="button"
              className={`chip ${overdueOnly ? 'on' : ''}`}
              onClick={() => setOverdueOnly((v) => !v)}
            >
              <AlertCircle size={13} />
              Overdue
            </button>
          </div>
        </div>

        {activityPaged.total === 0 ? (
          <div style={{ padding: '16px 0', color: '#6A6E85', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} />
            No tasks match the selected activity filters.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {activityPaged.items.map((task) => {
              const priority = PRIORITY_CONFIG[task.priority];
              const column = COLUMN_TYPE_CONFIG[task.columnType];
              const isPersonal = task.workspaceType === 'PERSONAL';
              const overdue = isTaskOverdue(task, task.columnType);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => navigate(getTaskBoardPath(task))}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1px solid #E7E5DF',
                    background: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ minWidth: 0, display: 'grid', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: isPersonal ? '#CCFBF1' : '#EEEDFB',
                          color: isPersonal ? '#0F766E' : '#3B36C4',
                        }}
                      >
                        {isPersonal ? 'Personal' : 'Organization'}
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>
                        {task.title}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#6A6E85' }}>
                      {task.organizationName} · {task.projectName} · {task.boardName}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '3px 8px',
                        borderRadius: 999,
                        background: column.bg,
                        color: column.color,
                      }}
                    >
                      {task.columnName}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '3px 8px',
                        borderRadius: 999,
                        background: priority.bg,
                        color: priority.color,
                      }}
                    >
                      {priority.label}
                    </span>
                    <span style={{ fontSize: 12, color: overdue ? '#B91C1C' : '#6A6E85', fontWeight: 600 }}>
                      {task.dueDate ? `Due ${formatShortDate(task.dueDate)}` : `Updated ${formatShortDate(task.updatedAt)}`}
                    </span>
                  </div>
                </button>
              );
            })}
            <div style={{ paddingTop: 6 }}>
              <Pagination
                showWhenSinglePage
                page={activityPaged.page}
                totalPages={activityPaged.totalPages}
                total={activityPaged.total}
                pageSize={ACTIVITY_PAGE_SIZE}
                onPageChange={setActivityPage}
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
