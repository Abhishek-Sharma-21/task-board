import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  FolderKanban,
  Search,
  Share2,
  Sparkles,
  User,
} from 'lucide-react';
import { Pagination, paginateItems } from '../../../components/ui/Pagination';
import { Select } from '../../../components/ui/Select';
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

function ProgressBar({
  completed,
  total,
  gradient,
}: {
  completed: number;
  total: number;
  gradient: string;
}) {
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#6C7090' }}>
        <span>Completion</span>
        <strong style={{ color: '#181A2C' }}>
          {completed}/{total} ({pct}%)
        </strong>
      </div>
      <div style={{ height: 9, borderRadius: 999, background: '#EEEBFF', overflow: 'hidden' }}>
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: gradient,
            borderRadius: 999,
            transition: 'width 0.3s ease',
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
      <div className="panel" style={{ padding: 24, color: '#B91C1C', borderColor: '#FECACA', background: '#FEF2F2' }}>
        {error}
      </div>
    );
  }

  const firstName = user?.name?.trim().split(/\s+/)[0] || '';

  return (
    <div style={{ display: 'grid', gap: 18, maxWidth: 1360 }}>
      {/* Welcome Banner */}
      <div className="tb-dash-hero">
        <div style={{ minWidth: 0 }}>
          <span
            className="landing-pill"
            style={{ fontSize: 11, padding: '4px 11px', marginBottom: 10 }}
          >
            Unified Overview
          </span>
          <h1
            className="title"
            style={{ margin: 0, fontSize: 'clamp(24px, 2.4vw, 30px)', fontWeight: 800, letterSpacing: '-0.03em' }}
          >
            {firstName ? `Welcome back, ${firstName}!` : 'Overall Dashboard'}
          </h1>
          <div className="muted" style={{ marginTop: 6, fontSize: 14 }}>
            Let&apos;s get things done today — combined activity across your teams and My Space.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link
            to="/ai"
            className="btn-ghost"
            style={{
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              color: '#4E37D6',
              background: '#F4F1FF',
              borderColor: 'rgba(110, 92, 238, 0.2)',
            }}
          >
            <Sparkles size={15} />
            AI Assistant
          </Link>
          <Link
            to="/my-space"
            className="btn-ghost"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            My Space
          </Link>
          <Link
            to="/personal/projects"
            className="btn-primary"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <FolderKanban size={15} />
            Personal Projects
          </Link>
        </div>
      </div>

      {/* 5 Glossy 3D KPI Stat Cards */}
      <div className="tb-dash-kpi-grid">
        <div className="tb-dash-kpi">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#6C7090' }}>Organizations</div>
            <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: '#181A2C', lineHeight: 1.15, marginTop: 4 }}>
              {orgWorkspaces.length}
            </div>
            <div style={{ fontSize: 11.5, color: '#747896', marginTop: 2 }}>+ 1 Personal space</div>
          </div>
          <span
            className="tb-kpi-badge"
            style={{
              background: 'linear-gradient(145deg, #8B7BFF 0%, #5B46E8 100%)',
              boxShadow: '0 8px 18px rgba(91, 70, 232, 0.3), inset 0 2px 3px rgba(255,255,255,0.42)',
            }}
            aria-hidden="true"
          >
            <Building2 size={20} />
          </span>
        </div>

        <div className="tb-dash-kpi">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#6C7090' }}>Total Projects</div>
            <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: '#181A2C', lineHeight: 1.15, marginTop: 4 }}>
              {orgProjects.length + personalProjects.length + sharedCount}
            </div>
            <div style={{ fontSize: 11.5, color: '#747896', marginTop: 2 }}>
              {orgProjects.length} org · {personalProjects.length} private · {sharedCount} shared
            </div>
          </div>
          <span
            className="tb-kpi-badge"
            style={{
              background: 'linear-gradient(145deg, #60A5FA 0%, #2563EB 100%)',
              boxShadow: '0 8px 18px rgba(37, 99, 235, 0.28), inset 0 2px 3px rgba(255,255,255,0.42)',
            }}
            aria-hidden="true"
          >
            <FolderKanban size={20} />
          </span>
        </div>

        <div className="tb-dash-kpi">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#6C7090' }}>Total Tasks</div>
            <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: '#5640E5', lineHeight: 1.15, marginTop: 4 }}>
              {totalTasks}
            </div>
            <div style={{ fontSize: 11.5, color: '#747896', marginTop: 2 }}>
              {totalCompleted} done · {Math.max(totalTasks - totalCompleted, 0)} open
            </div>
          </div>
          <span
            className="tb-kpi-badge"
            style={{
              background: 'linear-gradient(145deg, #34D399 0%, #10B981 100%)',
              boxShadow: '0 8px 18px rgba(16, 185, 129, 0.28), inset 0 2px 3px rgba(255,255,255,0.42)',
            }}
            aria-hidden="true"
          >
            <Check size={22} strokeWidth={2.8} />
          </span>
        </div>

        <div className="tb-dash-kpi">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#6C7090' }}>Due Soon (3d)</div>
            <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: '#D97706', lineHeight: 1.15, marginTop: 4 }}>
              {totalDueSoon}
            </div>
            <div style={{ fontSize: 11.5, color: '#747896', marginTop: 2 }}>Upcoming deadlines</div>
          </div>
          <span
            className="tb-kpi-badge"
            style={{
              background: 'linear-gradient(145deg, #FBBF24 0%, #F59E0B 100%)',
              boxShadow: '0 8px 18px rgba(245, 158, 11, 0.28), inset 0 2px 3px rgba(255,255,255,0.42)',
            }}
            aria-hidden="true"
          >
            <Clock size={20} />
          </span>
        </div>

        <div className="tb-dash-kpi">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: totalOverdue > 0 ? '#DC2626' : '#059669' }}>
              Overdue
            </div>
            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                letterSpacing: '-0.03em',
                color: totalOverdue > 0 ? '#DC2626' : '#059669',
                lineHeight: 1.15,
                marginTop: 4,
              }}
            >
              {totalOverdue}
            </div>
            <div style={{ fontSize: 11.5, color: '#747896', marginTop: 2 }}>
              {totalOverdue > 0 ? 'Requires attention' : 'All caught up'}
            </div>
          </div>
          <span
            className="tb-kpi-badge"
            style={{
              background:
                totalOverdue > 0
                  ? 'linear-gradient(145deg, #FB7185 0%, #E11D48 100%)'
                  : 'linear-gradient(145deg, #34D399 0%, #059669 100%)',
              boxShadow:
                totalOverdue > 0
                  ? '0 8px 18px rgba(225, 29, 72, 0.28), inset 0 2px 3px rgba(255,255,255,0.42)'
                  : '0 8px 18px rgba(5, 150, 105, 0.28), inset 0 2px 3px rgba(255,255,255,0.42)',
            }}
            aria-hidden="true"
          >
            {totalOverdue > 0 ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
          </span>
        </div>
      </div>

      {/* Two-Column Breakdown Grid: Organization vs Personal */}
      <div className="tb-dash-split">
        {/* Organization Activity Card */}
        <section aria-label="Organization activity" className="panel" style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 700, fontSize: 16.5, color: '#181A2C' }}>
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: 'linear-gradient(145deg, #EFEAFF 0%, #E1D8FF 100%)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#5640E5',
                }}
              >
                <Building2 size={17} />
              </span>
              Organization Activity
            </div>
            <span className="pill">{orgPaged.total} joined</span>
          </div>

          <ProgressBar
            completed={orgCompleted}
            total={orgTotal}
            gradient="linear-gradient(90deg, #7C66FF 0%, #553FE5 100%)"
          />

          {orgWorkspaces.length === 0 ? (
            <div style={{ fontSize: 13.5, color: '#6C7090', padding: '10px 0' }}>
              No organizations joined yet. Check{' '}
              <Link to="/invitations" style={{ color: '#5640E5', fontWeight: 600 }}>
                Invitations
              </Link>{' '}
              or create an organization from the sidebar.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 9 }}>
              {orgPaged.items.map((org) => (
                <button
                  key={org.id}
                  type="button"
                  className="tb-dash-org-row"
                  onClick={() => {
                    setSelectedOrganizationId(org.id);
                    navigate('/board');
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                    <span
                      style={{
                        width: 36,
                        height: 36,
                        flex: 'none',
                        borderRadius: 11,
                        background: 'linear-gradient(145deg, #8B7BFF 0%, #5B46E8 100%)',
                        color: '#FFFFFF',
                        fontSize: 13,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 4px 10px rgba(91, 70, 232, 0.22)',
                      }}
                    >
                      {org.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14, color: '#181A2C' }}>{org.name}</div>
                      <div style={{ fontSize: 12, color: '#6C7090' }}>
                        {org.projectCount} projects · {org.boardCount} boards · {org.taskCount} tasks
                      </div>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 700, fontSize: 16.5, color: '#181A2C' }}>
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: 'linear-gradient(145deg, #E0FAF5 0%, #CCFBF1 100%)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#0D9488',
                }}
              >
                <User size={17} />
              </span>
              Personal Activity
            </div>
            <span className="pill" style={{ background: '#CCFBF1', color: '#0F766E' }}>
              {personalWorkspace?.name ?? 'My Space'}
            </span>
          </div>

          <ProgressBar
            completed={personalCompleted}
            total={personalTotal}
            gradient="linear-gradient(90deg, #2DD4BF 0%, #0D9488 100%)"
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
            <div className="tb-dash-mini-stat">
              <div style={{ fontSize: 11, color: '#6C7090', fontWeight: 600 }}>Private Projects</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#181A2C', marginTop: 3 }}>
                {personalProjects.length}
              </div>
            </div>
            <div className="tb-dash-mini-stat">
              <div style={{ fontSize: 11, color: '#6C7090', fontWeight: 600 }}>Private Tasks</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#181A2C', marginTop: 3 }}>
                {personalTotal}
              </div>
            </div>
            <div className="tb-dash-mini-stat">
              <div style={{ fontSize: 11, color: '#6C7090', fontWeight: 600 }}>Shared With Me</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#181A2C', marginTop: 3 }}>
                {sharedCount}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to="/my-space" className="chip" style={{ textDecoration: 'none', fontWeight: 600, color: '#4E37D6' }}>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                background: 'linear-gradient(145deg, #EFEAFF 0%, #E1D8FF 100%)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#5640E5',
              }}
            >
              <CheckCircle2 size={17} />
            </span>
            <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: '#181A2C' }}>
              All Workspace Activity ({activityPaged.total})
            </h2>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', minWidth: 210 }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#747896',
                }}
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter activity..."
                className="tb-auth-input"
                style={{ padding: '7px 12px 7px 32px', borderRadius: 999, fontSize: 13 }}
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

            <Select
              aria-label="Filter activity stage"
              value={stageFilter}
              onChange={(val) => setStageFilter(val as BoardColumnType | 'ALL')}
              pill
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
          <div style={{ padding: '16px 0', color: '#6C7090', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} />
            No tasks match the selected activity filters.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 9 }}>
            {activityPaged.items.map((task) => {
              const priority = PRIORITY_CONFIG[task.priority];
              const column = COLUMN_TYPE_CONFIG[task.columnType];
              const isPersonal = task.workspaceType === 'PERSONAL';
              const overdue = isTaskOverdue(task, task.columnType);
              return (
                <button
                  key={task.id}
                  type="button"
                  className="tb-dash-task-row"
                  onClick={() => navigate(getTaskBoardPath(task))}
                >
                  <div style={{ minWidth: 0, display: 'grid', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 9px',
                          borderRadius: 999,
                          background: isPersonal ? '#CCFBF1' : '#EEEBFF',
                          color: isPersonal ? '#0F766E' : '#4E37D6',
                        }}
                      >
                        {isPersonal ? 'Personal' : 'Organization'}
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 600, color: '#181A2C' }}>
                        {task.title}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#6C7090' }}>
                      {task.organizationName} · {task.projectName} · {task.boardName}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '3px 9px',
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
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: priority.bg,
                        color: priority.color,
                      }}
                    >
                      {priority.label}
                    </span>
                    <span style={{ fontSize: 12, color: overdue ? '#DC2626' : '#6C7090', fontWeight: 600 }}>
                      {task.dueDate
                        ? `Due ${formatShortDate(task.dueDate)}`
                        : `Updated ${formatShortDate(task.updatedAt)}`}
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
