import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckSquare,
  ExternalLink,
  FolderKanban,
  LayoutGrid,
  Search,
} from 'lucide-react';
import { Pagination, paginateItems } from '../../../components/ui/Pagination';
import { Select } from '../../../components/ui/Select';
import { AllTasksSkeleton } from '../../../components/ui/Skeleton';
import { runSummarySwr } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { tasksApi } from '../api/tasks.api';
import {
  COLUMN_TYPE_CONFIG,
  PRIORITY_CONFIG,
  formatShortDate,
  getAvatarColor,
  getInitials,
  isTaskOverdue,
} from '../components/task-ui.utils';
import type {
  DashboardBoardItem,
  DashboardOrganizationItem,
  DashboardOverviewResponse,
  DashboardProjectItem,
  MyTaskItem,
  TaskPriority,
} from '../types/task.types';
import type { BoardColumnType } from '../../boards/types/board.types';

type DashboardSection = 'ALL' | 'ORGANIZATIONS' | 'PROJECTS' | 'BOARDS' | 'TASKS';

const DASHBOARD_CARD_PAGE_SIZE = 6;
const DASHBOARD_TASK_PAGE_SIZE = 10;

const ORG_ROLE_STYLES: Record<DashboardOrganizationItem['role'], { bg: string; color: string }> = {
  Owner: { bg: '#EEEBFF', color: '#4D38D6' },
  Admin: { bg: '#DBEAFE', color: '#1D4ED8' },
  Member: { bg: '#F3F4F6', color: '#4B5563' },
};

const PROJECT_STATUS_STYLES: Record<
  DashboardProjectItem['status'],
  { bg: string; color: string }
> = {
  Planning: { bg: '#E0E7FF', color: '#3730A3' },
  Active: { bg: '#DCFCE7', color: '#166534' },
  'On Hold': { bg: '#FEF3C7', color: '#92400E' },
  Completed: { bg: '#DBEAFE', color: '#1D4ED8' },
  Cancelled: { bg: '#FEE2E2', color: '#991B1B' },
};

const EMPTY_OVERVIEW: DashboardOverviewResponse = {
  organizations: [],
  projects: [],
  boards: [],
  tasks: [],
};

function SectionHeader({
  title,
  count,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  count: number;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#181A2C' }}>{title}</h2>
        <span className="pill">{count}</span>
        {subtitle && <span className="muted">{subtitle}</span>}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          className="btn-ghost"
          onClick={onAction}
          style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/** Cross-organization workspace dashboard backing the sidebar's "All tasks" (`/board`) route. */
export function AllTasksPage() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const selectedOrganizationId = useOrganizationStore((s) => s.selectedOrganizationId);
  const setSelectedOrganizationId = useOrganizationStore((s) => s.setSelectedOrganizationId);

  const [overview, setOverview] = useState<DashboardOverviewResponse>(EMPTY_OVERVIEW);
  const [orgOptions, setOrgOptions] = useState<DashboardOrganizationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [section, setSection] = useState<DashboardSection>('ALL');
  const [search, setSearch] = useState('');
  const [orgFilter, setOrgFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<BoardColumnType | 'ALL'>('ALL');
  const [assignedToMeOnly, setAssignedToMeOnly] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [orgPage, setOrgPage] = useState(1);
  const [projectPage, setProjectPage] = useState(1);
  const [boardPage, setBoardPage] = useState(1);
  const [taskPage, setTaskPage] = useState(1);

  useEffect(() => {
    setOrgPage(1);
    setProjectPage(1);
    setBoardPage(1);
  }, [orgFilter, search, section]);

  useEffect(() => {
    setTaskPage(1);
  }, [orgFilter, search, priorityFilter, statusFilter, assignedToMeOnly, overdueOnly, section]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    const effectiveOrgId =
      orgFilter !== 'ALL' ? orgFilter : selectedOrganizationId ?? undefined;
    const trimmedSearch = search.trim() || undefined;
    const cacheKey = `org-dashboard:${token ?? 'anon'}:${effectiveOrgId ?? 'ALL'}:${taskPage}:${trimmedSearch ?? ''}:${priorityFilter}:${statusFilter}:${assignedToMeOnly}:${overdueOnly}`;
    runSummarySwr<DashboardOverviewResponse>(
      cacheKey,
      () =>
        tasksApi.dashboard(token, {
          ...(effectiveOrgId
            ? { organizationId: effectiveOrgId, workspaceType: 'ORGANIZATION' }
            : {}),
          taskPage,
          taskLimit: DASHBOARD_TASK_PAGE_SIZE,
          search: trimmedSearch,
          priority: priorityFilter !== 'ALL' ? priorityFilter : undefined,
          stageFilter: statusFilter !== 'ALL' ? statusFilter : undefined,
          assignedToMeOnly: assignedToMeOnly || undefined,
          overdueOnly: overdueOnly || undefined,
        }),
      {
        isCancelled: () => cancelled,
        onData: (res) => {
          setOverview(res);
          if (orgFilter === 'ALL') {
            setOrgOptions(res.organizations);
          }
          setHasLoaded(true);
        },
        onLoadingChange: (isLoading) => setLoading(isLoading),
        onError: (err) => {
          setError(err instanceof Error ? err.message : 'Failed to load workspace dashboard');
          setHasLoaded(true);
        },
      },
    );
    return () => {
      cancelled = true;
    };
  }, [
    token,
    selectedOrganizationId,
    orgFilter,
    taskPage,
    search,
    priorityFilter,
    statusFilter,
    assignedToMeOnly,
    overdueOnly,
  ]);

  const q = search.trim().toLowerCase();

  const filteredOrgs = useMemo(() => {
    return overview.organizations.filter((org) => {
      if (orgFilter !== 'ALL' && org.id !== orgFilter) return false;
      if (!q) return true;
      return (
        org.name.toLowerCase().includes(q) ||
        (org.description ?? '').toLowerCase().includes(q) ||
        org.role.toLowerCase().includes(q)
      );
    });
  }, [overview.organizations, orgFilter, q]);

  const filteredProjects = useMemo(() => {
    return overview.projects.filter((proj) => {
      if (orgFilter !== 'ALL' && proj.organizationId !== orgFilter) return false;
      if (!q) return true;
      return (
        proj.name.toLowerCase().includes(q) ||
        proj.organizationName.toLowerCase().includes(q) ||
        (proj.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [overview.projects, orgFilter, q]);

  const filteredBoards = useMemo(() => {
    return overview.boards.filter((board) => {
      if (orgFilter !== 'ALL' && board.organizationId !== orgFilter) return false;
      if (!q) return true;
      return (
        board.name.toLowerCase().includes(q) ||
        board.projectName.toLowerCase().includes(q) ||
        board.organizationName.toLowerCase().includes(q) ||
        (board.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [overview.boards, orgFilter, q]);

  const filteredTasks = useMemo<MyTaskItem[]>(() => {
    if (overview.tasksPagination) {
      return overview.tasks;
    }
    return overview.tasks.filter((task) => {
      if (orgFilter !== 'ALL' && task.organizationId !== orgFilter) return false;
      if (q) {
        const matches =
          task.title.toLowerCase().includes(q) ||
          task.organizationName.toLowerCase().includes(q) ||
          task.projectName.toLowerCase().includes(q) ||
          task.boardName.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (priorityFilter !== 'ALL' && task.priority !== priorityFilter) return false;
      if (statusFilter !== 'ALL' && task.columnType !== statusFilter) return false;
      if (assignedToMeOnly && user && !task.assignees.some((a) => a.id === user.id)) {
        return false;
      }
      if (overdueOnly && !isTaskOverdue(task, task.columnType)) return false;
      return true;
    });
  }, [overview.tasks, overview.tasksPagination, orgFilter, q, priorityFilter, statusFilter, assignedToMeOnly, overdueOnly, user]);

  // Scope KPI metrics by organization selection (before search/task-chip filters)
  const scopedOrgs = useMemo(
    () =>
      orgFilter === 'ALL'
        ? overview.organizations
        : overview.organizations.filter((o) => o.id === orgFilter),
    [overview.organizations, orgFilter],
  );
  const scopedProjects = useMemo(
    () =>
      orgFilter === 'ALL'
        ? overview.projects
        : overview.projects.filter((p) => p.organizationId === orgFilter),
    [overview.projects, orgFilter],
  );
  const scopedBoards = useMemo(
    () =>
      orgFilter === 'ALL'
        ? overview.boards
        : overview.boards.filter((b) => b.organizationId === orgFilter),
    [overview.boards, orgFilter],
  );
  const scopedTasks = useMemo(
    () =>
      orgFilter === 'ALL'
        ? overview.tasks
        : overview.tasks.filter((t) => t.organizationId === orgFilter),
    [overview.tasks, orgFilter],
  );

  const summary = useMemo(() => {
    const ownedOrAdminOrgs = scopedOrgs.filter((o) => o.role === 'Owner' || o.role === 'Admin').length;
    const activeProjects = scopedProjects.filter((p) => p.status === 'Active' && !p.archivedAt).length;
    const totalColumns = scopedBoards.reduce((sum, b) => sum + b.columnCount, 0);
    const assignedToMe =
      overview.taskStats?.assignedToMe ??
      (user ? scopedTasks.filter((t) => t.assignees.some((a) => a.id === user.id)).length : 0);
    const overdueTasks =
      overview.taskStats?.overdue ??
      scopedTasks.filter((t) => isTaskOverdue(t, t.columnType)).length;
    return { ownedOrAdminOrgs, activeProjects, totalColumns, assignedToMe, overdueTasks };
  }, [scopedOrgs, scopedProjects, scopedBoards, scopedTasks, overview.taskStats, user]);

  const showOrgs = section === 'ALL' || section === 'ORGANIZATIONS';
  const showProjects = section === 'ALL' || section === 'PROJECTS';
  const showBoards = section === 'ALL' || section === 'BOARDS';
  const showTasks = section === 'ALL' || section === 'TASKS';

  const pagedOrgs = useMemo(
    () => paginateItems(filteredOrgs, orgPage, DASHBOARD_CARD_PAGE_SIZE),
    [filteredOrgs, orgPage],
  );
  const pagedProjects = useMemo(
    () => paginateItems(filteredProjects, projectPage, DASHBOARD_CARD_PAGE_SIZE),
    [filteredProjects, projectPage],
  );
  const pagedBoards = useMemo(
    () => paginateItems(filteredBoards, boardPage, DASHBOARD_CARD_PAGE_SIZE),
    [filteredBoards, boardPage],
  );
  const pagedTasks = useMemo(
    () =>
      overview.tasksPagination
        ? {
            items: filteredTasks,
            page: overview.tasksPagination.page,
            totalPages: overview.tasksPagination.totalPages,
            total: overview.tasksPagination.total,
          }
        : paginateItems(filteredTasks, taskPage, DASHBOARD_TASK_PAGE_SIZE),
    [filteredTasks, taskPage, overview.tasksPagination],
  );

  const statCards: Array<{
    key: Exclude<DashboardSection, 'ALL'>;
    label: string;
    value: number;
    meta: string;
    accent: string;
    bg: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'ORGANIZATIONS',
      label: 'Organizations Joined',
      value: scopedOrgs.length,
      meta: `${summary.ownedOrAdminOrgs} managed by you`,
      accent: '#5E4AE8',
      bg: '#EEEBFF',
      icon: <Building2 size={18} color="#5E4AE8" />,
    },
    {
      key: 'PROJECTS',
      label: 'Projects',
      value: scopedProjects.length,
      meta: `${summary.activeProjects} active`,
      accent: '#059669',
      bg: '#DCFCE7',
      icon: <FolderKanban size={18} color="#059669" />,
    },
    {
      key: 'BOARDS',
      label: 'Boards',
      value: scopedBoards.length,
      meta: `${summary.totalColumns} workflow columns`,
      accent: '#1D4ED8',
      bg: '#DBEAFE',
      icon: <LayoutGrid size={18} color="#1D4ED8" />,
    },
    {
      key: 'TASKS',
      label: 'Tasks',
      value: overview.taskStats?.total ?? scopedTasks.length,
      meta: `${summary.assignedToMe} assigned to you · ${summary.overdueTasks} overdue`,
      accent: '#B45309',
      bg: '#FEF3C7',
      icon: <CheckSquare size={18} color="#B45309" />,
    },
  ];

  function openBoard(orgId: string, projectId: string, boardId: string) {
    navigate(`/organizations/${orgId}/projects/${projectId}?boardId=${boardId}`);
  }

  function renderBoardCard(board: DashboardBoardItem) {
    const pct = board.taskCount > 0 ? Math.round((board.doneCount / board.taskCount) * 100) : 0;
    return (
      <div key={board.id} className="tb-project-card" style={{ padding: 16, gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: '#6C7090', marginBottom: 3, wordBreak: 'break-word' }}>
              {board.organizationName} / {board.projectName}
            </div>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#181A2C', wordBreak: 'break-word' }}>
              {board.name}
            </div>
          </div>
          {board.isDefault && (
            <span className="pill" style={{ background: '#EEEBFF', color: '#4D38D6' }}>
              Default
            </span>
          )}
        </div>

        {board.description && (
          <div className="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>
            {board.description}
          </div>
        )}

        <div style={{ display: 'grid', gap: 6 }}>
          <div className="bar">
            <div style={{ width: `${pct}%` }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#6C7090' }}>
            <span>
              {board.doneCount}/{board.taskCount} tasks done
            </span>
            <span>{board.columnCount} columns</span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => openBoard(board.organizationId, board.projectId, board.id)}
            style={{ minHeight: 32, padding: '0 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            Open board <ExternalLink size={12} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 18, maxWidth: 1360 }}>
      {/* Header */}
      <div className="tb-dash-hero" style={{ padding: '18px 22px', alignItems: 'center' }}>
        <div>
          <span className="landing-pill" style={{ fontSize: 11, padding: '3px 10px', marginBottom: 8 }}>
            Workspace Overview
          </span>
          <h1 className="title" style={{ margin: 0, fontWeight: 800, fontSize: 26, letterSpacing: '-0.03em' }}>
            Overview
          </h1>
          <div className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>
            {user ? `Welcome back, ${user.name}. ` : ''}
            Your joined organizations, projects, boards, and tasks in one place.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', minWidth: 230 }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#6C7090' }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search orgs, projects, boards, tasks..."
              className="tb-control"
              style={{ padding: '8px 12px 8px 34px', fontSize: 13, borderRadius: 999 }}
            />
          </div>

          <Select
            aria-label="Filter by organization"
            value={orgFilter}
            onChange={setOrgFilter}
            pill
            menuMinWidth={190}
            style={{ minWidth: 168 }}
            options={[
              { value: 'ALL', label: 'All organizations' },
              ...(orgOptions.length > 0 ? orgOptions : overview.organizations).map((org) => ({
                value: org.id,
                label: org.name,
              })),
            ]}
          />
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 14,
        }}
      >
        {statCards.map((card) => {
          const isSelected = section === card.key;
          return (
            <button
              key={card.key}
              type="button"
              className="tb-dash-kpi"
              onClick={() => setSection((prev) => (prev === card.key ? 'ALL' : card.key))}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                border: isSelected ? `1.5px solid ${card.accent}` : undefined,
                boxShadow: isSelected ? '0 12px 28px rgba(94, 74, 232, 0.16)' : undefined,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#6C7090' }}>{card.label}</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: '#181A2C', lineHeight: 1.15, marginTop: 4, letterSpacing: '-0.03em' }}>
                  {card.value}
                </div>
                <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                  {card.meta}
                </div>
              </div>
              <span
                style={{
                  width: 42,
                  height: 42,
                  flex: 'none',
                  borderRadius: 13,
                  background: card.bg,
                  boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.8)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {card.icon}
              </span>
            </button>
          );
        })}
      </div>

      {/* Section Switcher */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {(
          [
            { id: 'ALL', label: 'All Overview' },
            { id: 'ORGANIZATIONS', label: `Organizations (${filteredOrgs.length})` },
            { id: 'PROJECTS', label: `Projects (${filteredProjects.length})` },
            { id: 'BOARDS', label: `Boards (${filteredBoards.length})` },
            { id: 'TASKS', label: `Tasks (${filteredTasks.length})` },
          ] as Array<{ id: DashboardSection; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`chip ${section === item.id ? 'on' : ''}`}
            onClick={() => setSection(item.id)}
            style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 10,
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {loading && !hasLoaded ? (
        <AllTasksSkeleton />
      ) : (
        <div style={{ display: 'grid', gap: 24 }}>
          {/* Organizations Joined */}
          {showOrgs && (
            <section style={{ display: 'grid', gap: 12 }}>
              <SectionHeader
                title="Organizations Joined"
                count={filteredOrgs.length}
                actionLabel={section === 'ALL' && filteredOrgs.length > 0 ? 'Focus section' : section === 'ORGANIZATIONS' ? 'Show all sections' : undefined}
                onAction={() => setSection((prev) => (prev === 'ORGANIZATIONS' ? 'ALL' : 'ORGANIZATIONS'))}
              />
              {filteredOrgs.length === 0 ? (
                <div className="empty">
                  {overview.organizations.length === 0
                    ? 'You have not joined any organizations yet.'
                    : 'No organizations match your search.'}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
                  {pagedOrgs.items.map((org) => {
                    const roleStyle = ORG_ROLE_STYLES[org.role];
                    return (
                      <div key={org.id} className="tb-project-card" style={{ padding: 16, gap: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <span
                              style={{
                                width: 34,
                                height: 34,
                                flex: 'none',
                                borderRadius: 10,
                                background: 'linear-gradient(145deg, #8B7BFF 0%, #5B46E8 100%)',
                                color: '#fff',
                                fontSize: 12.5,
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 4px 10px rgba(91, 70, 232, 0.22)',
                              }}
                              aria-hidden="true"
                            >
                              {org.name.slice(0, 2).toUpperCase()}
                            </span>
                            <div style={{ fontWeight: 700, fontSize: 15.5, color: '#181A2C', wordBreak: 'break-word' }}>
                              {org.name}
                            </div>
                          </div>
                          <span className="pill" style={{ background: roleStyle.bg, color: roleStyle.color }}>
                            {org.role}
                          </span>
                        </div>
                        <div className="muted" style={{ fontSize: 13, minHeight: 34, lineHeight: 1.45 }}>
                          {org.description || 'No description'}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#6C7090', flexWrap: 'wrap', gap: 8 }}>
                          <span>
                            {org.projectCount} projects · {org.boardCount} boards · {org.taskCount} tasks
                          </span>
                          <span>Joined {formatShortDate(org.joinedAt)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => {
                              setSelectedOrganizationId(org.id);
                              navigate(`/organizations/${org.id}`);
                            }}
                            style={{ minHeight: 32, padding: '0 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            Open organization <ExternalLink size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <Pagination
                showWhenSinglePage
                page={pagedOrgs.page}
                totalPages={pagedOrgs.totalPages}
                total={pagedOrgs.total}
                pageSize={DASHBOARD_CARD_PAGE_SIZE}
                onPageChange={setOrgPage}
              />
            </section>
          )}

          {/* Projects */}
          {showProjects && (
            <section style={{ display: 'grid', gap: 12 }}>
              <SectionHeader
                title="Projects"
                count={filteredProjects.length}
                actionLabel={section === 'ALL' && filteredProjects.length > 0 ? 'Focus section' : section === 'PROJECTS' ? 'Show all sections' : undefined}
                onAction={() => setSection((prev) => (prev === 'PROJECTS' ? 'ALL' : 'PROJECTS'))}
              />
              {filteredProjects.length === 0 ? (
                <div className="empty">
                  {overview.projects.length === 0
                    ? 'No projects across your organizations yet.'
                    : 'No projects match your filters.'}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 14 }}>
                  {pagedProjects.items.map((project) => {
                    const pStatus = PROJECT_STATUS_STYLES[project.status];
                    const pPriority = PRIORITY_CONFIG[project.priority] ?? PRIORITY_CONFIG.Medium;
                    const dueLabel = formatShortDate(project.dueDate);
                    return (
                      <div key={project.id} className="tb-project-card" style={{ padding: 16, gap: 10 }}>
                        <div>
                          <div style={{ fontSize: 12, color: '#6C7090', marginBottom: 3 }}>
                            {project.organizationName}
                          </div>
                          <div style={{ fontWeight: 700, fontSize: 16, color: '#181A2C', wordBreak: 'break-word' }}>
                            {project.name}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <span className="pill" style={{ background: pStatus.bg, color: pStatus.color }}>
                            {project.status}
                          </span>
                          <span className="pill" style={{ background: pPriority.bg, color: pPriority.color }}>
                            {pPriority.label}
                          </span>
                          {project.archivedAt && (
                            <span className="pill" style={{ background: '#F3F4F6', color: '#4B5563' }}>
                              Archived
                            </span>
                          )}
                        </div>

                        <div className="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>
                          {project.description || 'No description'}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#6C7090' }}>
                          <span>
                            {project.boardCount} boards · {project.taskCount} tasks
                          </span>
                          {dueLabel && <span>Due {dueLabel}</span>}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => navigate(`/organizations/${project.organizationId}/projects/${project.id}`)}
                            style={{ minHeight: 32, padding: '0 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            Open project <ExternalLink size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <Pagination
                showWhenSinglePage
                page={pagedProjects.page}
                totalPages={pagedProjects.totalPages}
                total={pagedProjects.total}
                pageSize={DASHBOARD_CARD_PAGE_SIZE}
                onPageChange={setProjectPage}
              />
            </section>
          )}

          {/* Boards */}
          {showBoards && (
            <section style={{ display: 'grid', gap: 12 }}>
              <SectionHeader
                title="Boards"
                count={filteredBoards.length}
                actionLabel={section === 'ALL' && filteredBoards.length > 0 ? 'Focus section' : section === 'BOARDS' ? 'Show all sections' : undefined}
                onAction={() => setSection((prev) => (prev === 'BOARDS' ? 'ALL' : 'BOARDS'))}
              />
              {filteredBoards.length === 0 ? (
                <div className="empty">
                  {overview.boards.length === 0
                    ? 'No boards created yet.'
                    : 'No boards match your filters.'}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 14 }}>
                  {pagedBoards.items.map(renderBoardCard)}
                </div>
              )}
              <Pagination
                showWhenSinglePage
                page={pagedBoards.page}
                totalPages={pagedBoards.totalPages}
                total={pagedBoards.total}
                pageSize={DASHBOARD_CARD_PAGE_SIZE}
                onPageChange={setBoardPage}
              />
            </section>
          )}

          {/* Tasks */}
          {showTasks && (
            <section style={{ display: 'grid', gap: 12 }}>
              <SectionHeader
                title="Tasks"
                count={pagedTasks.total}
                actionLabel={section === 'ALL' && pagedTasks.total > 0 ? 'Focus section' : section === 'TASKS' ? 'Show all sections' : undefined}
                onAction={() => setSection((prev) => (prev === 'TASKS' ? 'ALL' : 'TASKS'))}
              />

              {/* Task-specific Filters */}
              <div className="tb-section-strip" style={{ padding: '10px 14px', justifyContent: 'flex-start' }}>
                <Select
                  aria-label="Filter by priority"
                  value={priorityFilter}
                  onChange={(val) => setPriorityFilter(val as TaskPriority | 'ALL')}
                  pill
                  size="sm"
                  style={{ minWidth: 132 }}
                  options={[
                    { value: 'ALL', label: 'All priorities' },
                    { value: 'Urgent', label: 'Urgent' },
                    { value: 'High', label: 'High' },
                    { value: 'Medium', label: 'Medium' },
                    { value: 'Low', label: 'Low' },
                  ]}
                />

                <Select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(val) => setStatusFilter(val as BoardColumnType | 'ALL')}
                  pill
                  size="sm"
                  style={{ minWidth: 132 }}
                  options={[
                    { value: 'ALL', label: 'All statuses' },
                    { value: 'TODO', label: 'To Do' },
                    { value: 'IN_PROGRESS', label: 'In Progress' },
                    { value: 'REVIEW', label: 'Review' },
                    { value: 'DONE', label: 'Done' },
                  ]}
                />

                <button
                  type="button"
                  className={`chip ${assignedToMeOnly ? 'on' : ''}`}
                  onClick={() => setAssignedToMeOnly((v) => !v)}
                  style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
                >
                  Assigned to me
                </button>

                <button
                  type="button"
                  className={`chip ${overdueOnly ? 'on' : ''}`}
                  onClick={() => setOverdueOnly((v) => !v)}
                  style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
                >
                  <AlertCircle size={13} /> Overdue
                </button>
              </div>

              {filteredTasks.length === 0 ? (
                <div className="empty" style={{ textAlign: 'center', padding: '36px 24px' }}>
                  <div style={{ fontWeight: 600, fontSize: 16, color: '#181A2C', marginBottom: 6 }}>
                    No tasks found
                  </div>
                  <div className="muted">
                    {overview.tasks.length === 0
                      ? 'Create a project and add tasks on its board to see them here.'
                      : 'Try adjusting your search or filters.'}
                  </div>
                </div>
              ) : (
                <div className="list">
                  {pagedTasks.items.map((task) => {
                    const pMeta = PRIORITY_CONFIG[task.priority] ?? PRIORITY_CONFIG.Medium;
                    const cMeta = COLUMN_TYPE_CONFIG[task.columnType] ?? COLUMN_TYPE_CONFIG.CUSTOM;
                    const overdue = isTaskOverdue(task, task.columnType);
                    const dueLabel = formatShortDate(task.dueDate);

                    return (
                      <div
                        key={task.id}
                        className="list-item"
                        style={{
                          flexWrap: 'wrap',
                          borderColor: overdue ? '#FECACA' : '#E6E2F5',
                        }}
                      >
                        <div style={{ flex: '1 1 280px', minWidth: 0, display: 'grid', gap: 5 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 600, fontSize: 14, color: '#181A2C' }}>
                              {task.title}
                            </span>
                            <span className="t" style={{ background: pMeta.bg, color: pMeta.color }}>
                              {pMeta.label}
                            </span>
                            <span className="t" style={{ background: cMeta.bg, color: cMeta.color }}>
                              {task.columnName}
                            </span>
                            {task.labels.map((label) => (
                              <span
                                key={label.id}
                                className="t"
                                style={{ background: `${label.color}22`, color: label.color }}
                              >
                                {label.name}
                              </span>
                            ))}
                          </div>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {task.organizationName} / {task.projectName} · {task.boardName}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          {task.assignees.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              {task.assignees.slice(0, 3).map((assignee) => (
                                <span
                                  key={assignee.id}
                                  title={assignee.name}
                                  className="av"
                                  style={{
                                    marginLeft: 0,
                                    background: getAvatarColor(assignee.id),
                                  }}
                                >
                                  {getInitials(assignee.name)}
                                </span>
                              ))}
                              {task.assignees.length > 3 && (
                                <span className="muted" style={{ fontSize: 11 }}>
                                  +{task.assignees.length - 3}
                                </span>
                              )}
                            </div>
                          )}

                          {dueLabel && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 12,
                                fontWeight: overdue ? 600 : 500,
                                color: overdue ? '#DC2626' : '#6C7090',
                              }}
                            >
                              <Calendar size={13} /> {dueLabel}
                            </span>
                          )}

                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => openBoard(task.organizationId, task.projectId, task.boardId)}
                            style={{
                              minHeight: 34,
                              padding: '0 10px',
                              fontSize: 12,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                          >
                            Open board <ExternalLink size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <Pagination
                showWhenSinglePage
                page={pagedTasks.page}
                totalPages={pagedTasks.totalPages}
                total={pagedTasks.total}
                pageSize={DASHBOARD_TASK_PAGE_SIZE}
                onPageChange={setTaskPage}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
