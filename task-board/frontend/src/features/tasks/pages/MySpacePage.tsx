import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  FolderKanban,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';
import { Pagination, paginateItems } from '../../../components/ui/Pagination';
import { MySpaceSkeleton } from '../../../components/ui/Skeleton';
import { runSummarySwr } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { tasksApi } from '../api/tasks.api';
import {
  COLUMN_TYPE_CONFIG,
  PRIORITY_CONFIG,
  formatShortDate,
  getTaskBoardPath,
  isTaskOverdue,
} from '../components/task-ui.utils';
import type { MySpaceResponse, MyTaskItem } from '../types/task.types';

function StatCard({
  label,
  value,
  tone = '#181A2C',
  badgeBg,
  badgeShadow,
  icon,
}: {
  label: string;
  value: number;
  tone?: string;
  badgeBg: string;
  badgeShadow: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="tb-dash-kpi" style={{ padding: '14px 16px' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: '#6C7090' }}>{label}</div>
        <div style={{ fontSize: 24, fontWeight: 800, color: tone, letterSpacing: '-0.03em', marginTop: 2 }}>
          {value}
        </div>
      </div>
      <span
        className="tb-kpi-badge"
        style={{ width: 38, height: 38, background: badgeBg, boxShadow: badgeShadow }}
        aria-hidden="true"
      >
        {icon}
      </span>
    </div>
  );
}

function TaskRow({
  task,
  onOpen,
}: {
  task: MyTaskItem;
  onOpen: (task: MyTaskItem) => void;
}) {
  const priority = PRIORITY_CONFIG[task.priority];
  const column = COLUMN_TYPE_CONFIG[task.columnType];
  const overdue = isTaskOverdue(task, task.columnType);

  return (
    <button
      type="button"
      className="tb-dash-task-row"
      onClick={() => onOpen(task)}
      style={{ padding: '11px 14px' }}
    >
      <div style={{ minWidth: 0, display: 'grid', gap: 3 }}>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: '#181A2C',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {task.title}
        </div>
        <div style={{ fontSize: 12, color: '#6C7090', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span>{task.organizationName}</span>
          <span>•</span>
          <span>{task.projectName}</span>
          <span>•</span>
          <span>{task.boardName}</span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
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
        {task.dueDate && (
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: overdue ? '#DC2626' : '#6C7090',
            }}
          >
            {overdue ? 'Overdue · ' : ''}
            {formatShortDate(task.dueDate)}
          </span>
        )}
      </div>
    </button>
  );
}

const PERSONAL_PROJECTS_PAGE_SIZE = 4;
const WORK_QUEUE_PAGE_SIZE = 6;

export function MySpacePage() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);

  const [data, setData] = useState<MySpaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'ALL' | 'PRIVATE' | 'ASSIGNED'>('ALL');
  const [projectsPage, setProjectsPage] = useState(1);
  const [workQueuePage, setWorkQueuePage] = useState(1);

  useEffect(() => {
    setWorkQueuePage(1);
  }, [activeTab]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    runSummarySwr<MySpaceResponse>(
      `my-space:${token ?? 'anon'}:${activeTab}:${workQueuePage}:${projectsPage}`,
      () =>
        tasksApi.mySpace(token, {
          tab: activeTab,
          page: workQueuePage,
          limit: WORK_QUEUE_PAGE_SIZE,
          projectPage: projectsPage,
          projectLimit: PERSONAL_PROJECTS_PAGE_SIZE,
        }),
      {
        isCancelled: () => cancelled,
        onData: (res) => setData(res),
        onLoadingChange: (isLoading) => setLoading(isLoading),
        onError: (err) =>
          setError(err instanceof Error ? err.message : 'Failed to load My Space'),
      },
    );
    return () => {
      cancelled = true;
    };
  }, [token, activeTab, workQueuePage, projectsPage]);

  if (loading && !data) {
    return <MySpaceSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="panel" style={{ padding: 24, display: 'grid', gap: 12 }}>
        <div style={{ color: '#B91C1C' }}>{error ?? 'Unable to load My Space'}</div>
      </div>
    );
  }

  const openTaskBoard = (task: MyTaskItem) => {
    navigate(getTaskBoardPath(task));
  };

  const visibleTasks =
    activeTab === 'PRIVATE'
      ? data.personalTasks
      : activeTab === 'ASSIGNED'
        ? data.assignedOrgTasks
        : [...data.personalTasks, ...data.assignedOrgTasks];

  const projectsPaged = data.personalProjectsPagination
    ? {
        items: data.personalProjects,
        page: data.personalProjectsPagination.page,
        totalPages: data.personalProjectsPagination.totalPages,
        total: data.personalProjectsPagination.total,
      }
    : paginateItems(data.personalProjects, projectsPage, PERSONAL_PROJECTS_PAGE_SIZE);

  const workQueuePaged =
    data.workQueueTasks && data.workQueuePagination
      ? {
          items: data.workQueueTasks,
          page: data.workQueuePagination.page,
          totalPages: data.workQueuePagination.totalPages,
          total: data.workQueuePagination.total,
        }
      : paginateItems(visibleTasks, workQueuePage, WORK_QUEUE_PAGE_SIZE);

  return (
    <div className="tb-projects-shell">
      {/* Header Banner */}
      <div className="tb-dash-hero" style={{ padding: '16px 22px' }}>
        <div>
          <span className="landing-pill" style={{ fontSize: 11, padding: '3px 10px', marginBottom: 8 }}>
            Private Workspace
          </span>
          <h1
            className="title"
            style={{
              margin: 0,
              fontWeight: 800,
              fontSize: 26,
              letterSpacing: '-0.03em',
              display: 'flex',
              alignItems: 'center',
              gap: 9,
            }}
          >
            <Sparkles size={22} color="#5E4AE8" />
            {data.personalWorkspace?.name || 'My Space'}
          </h1>
          <div className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>
            {user ? `${user.name}'s private area — ` : ''}
            track your personal projects alongside tasks assigned to you across organizations.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {data.sharedWithMeCount > 0 && (
            <Link
              to="/shared-with-me"
              className="chip"
              style={{ textDecoration: 'none', fontWeight: 600, color: '#4D38D6' }}
            >
              <Share2 size={14} />
              Shared with me ({data.sharedWithMeCount})
            </Link>
          )}
          <Link
            to="/personal/projects"
            className="btn-primary"
            style={{ textDecoration: 'none', minHeight: 38, padding: '0 15px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <FolderKanban size={15} />
            Manage Projects
          </Link>
        </div>
      </div>

      {/* 6 Glossy 3D KPI Stat Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 12,
        }}
      >
        <StatCard
          label="Personal Projects"
          value={data.stats.personalProjectsCount}
          badgeBg="linear-gradient(145deg, #8B7BFF 0%, #5B46E8 100%)"
          badgeShadow="0 6px 14px rgba(91,70,232,0.28)"
          icon={<FolderKanban size={18} />}
        />
        <StatCard
          label="Private Tasks"
          value={data.stats.totalPersonalTasks}
          tone="#5640E5"
          badgeBg="linear-gradient(145deg, #745CFF 0%, #553FE5 100%)"
          badgeShadow="0 6px 14px rgba(85,63,229,0.28)"
          icon={<Sparkles size={17} />}
        />
        <StatCard
          label="Assigned in Orgs"
          value={data.stats.totalAssignedOrgTasks}
          badgeBg="linear-gradient(145deg, #60A5FA 0%, #2563EB 100%)"
          badgeShadow="0 6px 14px rgba(37,99,235,0.26)"
          icon={<Users size={17} />}
        />
        <StatCard
          label="Pending"
          value={data.stats.pendingCount}
          tone="#D97706"
          badgeBg="linear-gradient(145deg, #FBBF24 0%, #F59E0B 100%)"
          badgeShadow="0 6px 14px rgba(245,158,11,0.26)"
          icon={<Clock size={17} />}
        />
        <StatCard
          label="Completed"
          value={data.stats.completedCount}
          tone="#059669"
          badgeBg="linear-gradient(145deg, #34D399 0%, #10B981 100%)"
          badgeShadow="0 6px 14px rgba(16,185,129,0.26)"
          icon={<Check size={19} strokeWidth={2.8} />}
        />
        <StatCard
          label="Overdue"
          value={data.stats.overdueCount}
          tone={data.stats.overdueCount > 0 ? '#DC2626' : '#059669'}
          badgeBg={
            data.stats.overdueCount > 0
              ? 'linear-gradient(145deg, #FB7185 0%, #E11D48 100%)'
              : 'linear-gradient(145deg, #34D399 0%, #059669 100%)'
          }
          badgeShadow={
            data.stats.overdueCount > 0
              ? '0 6px 14px rgba(225,29,72,0.26)'
              : '0 6px 14px rgba(5,150,105,0.26)'
          }
          icon={data.stats.overdueCount > 0 ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
        />
      </div>

      {/* Personal Projects Strip */}
      <section className="panel" style={{ padding: '16px 20px', display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="tb-icon-chip" style={{ width: 30, height: 30, borderRadius: 9 }} aria-hidden="true">
              <FolderKanban size={15} />
            </span>
            <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: '#181A2C' }}>
              Personal Projects ({data.stats.personalProjectsCount})
            </h2>
          </div>
          <Link to="/personal/projects" style={{ fontSize: 13, fontWeight: 600, color: '#5E4AE8', textDecoration: 'none' }}>
            Manage all →
          </Link>
        </div>

        {data.personalProjects.length === 0 ? (
          <div
            style={{
              background: '#FCFBFF',
              border: '1.5px dashed #DCD7EE',
              borderRadius: 14,
              padding: '16px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ color: '#4A4E6C', fontSize: 13.5 }}>
              You haven&apos;t created any private projects yet. Create one to organize your own work or invite collaborators per project.
            </div>
            <Link
              to="/personal/projects"
              className="btn-primary"
              style={{ textDecoration: 'none', minHeight: 36, padding: '0 14px', display: 'inline-flex', alignItems: 'center' }}
            >
              Go to Personal Projects
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            <div className="tb-projects-grid">
              {projectsPaged.items.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  className="tb-project-card"
                  onClick={() => navigate(`/personal/projects/${project.id}`)}
                  style={{ textAlign: 'left', padding: 14, gap: 6, minHeight: 0 }}
                >
                  <div style={{ fontWeight: 700, fontSize: 14.5, color: '#181A2C' }}>{project.name}</div>
                  <div
                    style={{
                      fontSize: 12.5,
                      color: '#6C7090',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {project.description || 'No description'}
                  </div>
                  <div style={{ display: 'flex', gap: 6, fontSize: 11, fontWeight: 600, color: '#4D38D6', marginTop: 2 }}>
                    <span className="pill" style={{ padding: '2px 8px', fontSize: 10.5 }}>{project.status}</span>
                    <span className="pill" style={{ padding: '2px 8px', fontSize: 10.5, background: '#F6F5FC', color: '#4A4E6C' }}>
                      {project.priority}
                    </span>
                  </div>
                </button>
              ))}
            </div>
            {projectsPaged.totalPages > 1 && (
              <Pagination
                showWhenSinglePage
                compact
                page={projectsPaged.page}
                totalPages={projectsPaged.totalPages}
                total={projectsPaged.total}
                pageSize={PERSONAL_PROJECTS_PAGE_SIZE}
                onPageChange={setProjectsPage}
              />
            )}
          </div>
        )}
      </section>

      {/* Work Queue — full-height white panel filling to bottom */}
      <section className="tb-projects-panel" style={{ padding: '18px 20px', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="tb-icon-chip" aria-hidden="true">
              <CheckCircle2 size={17} />
            </span>
            <div>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#181A2C' }}>
                Work Queue ({workQueuePaged.total})
              </h2>
              <div style={{ fontSize: 12, color: '#6C7090' }}>{WORK_QUEUE_PAGE_SIZE} per page</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`chip ${activeTab === 'ALL' ? 'on' : ''}`}
              onClick={() => setActiveTab('ALL')}
            >
              All ({data.stats.totalPersonalTasks + data.stats.totalAssignedOrgTasks})
            </button>
            <button
              type="button"
              className={`chip ${activeTab === 'PRIVATE' ? 'on' : ''}`}
              onClick={() => setActiveTab('PRIVATE')}
            >
              Private ({data.stats.totalPersonalTasks})
            </button>
            <button
              type="button"
              className={`chip ${activeTab === 'ASSIGNED' ? 'on' : ''}`}
              onClick={() => setActiveTab('ASSIGNED')}
            >
              Assigned in Orgs ({data.stats.totalAssignedOrgTasks})
            </button>
          </div>
        </div>

        {workQueuePaged.total === 0 ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: '#FCFBFF',
              border: '1.5px dashed #DCD7EE',
              borderRadius: 16,
              padding: 24,
              color: '#6C7090',
              fontSize: 14,
            }}
          >
            {data.stats.overdueCount > 0 ? <AlertCircle size={16} /> : <Clock size={16} />}
            No tasks match this view yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
            {workQueuePaged.items.map((task) => (
              <TaskRow key={task.id} task={task} onOpen={openTaskBoard} />
            ))}
          </div>
        )}

        <div className="tb-projects-footer">
          <Pagination
            page={workQueuePaged.page}
            totalPages={workQueuePaged.totalPages}
            total={workQueuePaged.total}
            pageSize={WORK_QUEUE_PAGE_SIZE}
            showWhenSinglePage
            onPageChange={setWorkQueuePage}
          />
        </div>
      </section>
    </div>
  );
}
