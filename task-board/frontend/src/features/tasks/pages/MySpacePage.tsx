import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, Share2, Sparkles } from 'lucide-react';
import { Pagination, paginateItems } from '../../../components/ui/Pagination';
import { DashboardSkeleton } from '../../../components/ui/Skeleton';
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
  tone = '#1B1D2A',
}: {
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid #E7E5DF',
        borderRadius: 14,
        padding: '14px 16px',
        display: 'grid',
        gap: 6,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 600, color: '#6A6E85' }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: tone }}>{value}</div>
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
      onClick={() => onOpen(task)}
      style={{
        width: '100%',
        textAlign: 'left',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '12px 14px',
        borderRadius: 12,
        border: '1px solid #E7E5DF',
        background: '#fff',
      }}
    >
      <div style={{ minWidth: 0, display: 'grid', gap: 4 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {task.title}
        </div>
        <div style={{ fontSize: 12, color: '#6A6E85', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
        {task.dueDate && (
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: overdue ? '#B91C1C' : '#6A6E85',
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

const PERSONAL_PROJECTS_PAGE_SIZE = 6;
const WORK_QUEUE_PAGE_SIZE = 10;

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
    return <DashboardSkeleton />;
  }

  if (error || !data) {
    return (
      <div style={{ padding: 24, display: 'grid', gap: 12 }}>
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
    <div style={{ display: 'grid', gap: 20, maxWidth: 1200 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="crumb" style={{ textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 11 }}>
            Private Workspace
          </div>
          <h1 className="title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={24} color="#4F46E5" />
            {data.personalWorkspace?.name || 'My Space'}
          </h1>
          <div className="muted" style={{ marginTop: 4 }}>
            {user ? `${user.name}'s private area — ` : ''}
            track your personal projects alongside tasks assigned to you across organizations.
          </div>
        </div>

        {data.sharedWithMeCount > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link
              to="/shared-with-me"
              className="chip"
              style={{ textDecoration: 'none', fontWeight: 600, color: '#3B36C4' }}
            >
              <Share2 size={14} />
              Shared with me ({data.sharedWithMeCount})
            </Link>
          </div>
        )}
      </div>

      {/* Productivity KPIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: 12,
        }}
      >
        <StatCard label="Personal Projects" value={data.stats.personalProjectsCount} />
        <StatCard label="Private Tasks" value={data.stats.totalPersonalTasks} tone="#4F46E5" />
        <StatCard label="Assigned Org Tasks" value={data.stats.totalAssignedOrgTasks} />
        <StatCard label="Pending" value={data.stats.pendingCount} tone="#B45309" />
        <StatCard label="Completed" value={data.stats.completedCount} tone="#166534" />
        <StatCard
          label="Overdue"
          value={data.stats.overdueCount}
          tone={data.stats.overdueCount > 0 ? '#B91C1C' : '#6A6E85'}
        />
      </div>

      {/* Personal Projects Quick Strip */}
      <section style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            Personal Projects ({data.stats.personalProjectsCount})
          </h2>
          <Link to="/personal/projects" style={{ fontSize: 13, fontWeight: 600, color: '#4F46E5', textDecoration: 'none' }}>
            Manage all →
          </Link>
        </div>

        {data.personalProjects.length === 0 ? (
          <div
            style={{
              background: '#fff',
              border: '1px dashed #DDDBD3',
              borderRadius: 14,
              padding: 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ color: '#4A4E63', fontSize: 14 }}>
              You haven&apos;t created any private projects yet. Create one to organize your own work or invite collaborators per project.
            </div>
            <Link to="/personal/projects" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
              Go to Personal Projects
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
              {projectsPaged.items.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => navigate(`/personal/projects/${project.id}`)}
                  style={{
                    textAlign: 'left',
                    background: '#fff',
                    border: '1px solid #E7E5DF',
                    borderRadius: 14,
                    padding: 16,
                    display: 'grid',
                    gap: 8,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 15, color: '#1B1D2A' }}>{project.name}</div>
                  <div style={{ fontSize: 13, color: '#6A6E85', minHeight: 18 }}>
                    {project.description || 'No description'}
                  </div>
                  <div style={{ display: 'flex', gap: 8, fontSize: 11, fontWeight: 600, color: '#4A4E63' }}>
                    <span>{project.status}</span>
                    <span>•</span>
                    <span>{project.priority}</span>
                  </div>
                </button>
              ))}
            </div>
            <Pagination
              showWhenSinglePage
              page={projectsPaged.page}
              totalPages={projectsPaged.totalPages}
              total={projectsPaged.total}
              pageSize={PERSONAL_PROJECTS_PAGE_SIZE}
              onPageChange={setProjectsPage}
            />
          </div>
        )}
      </section>

      {/* Personal + Assigned Org Tasks */}
      <section style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={18} color="#4F46E5" />
            Work Queue ({workQueuePaged.total})
          </h2>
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
              background: '#fff',
              border: '1px solid #E7E5DF',
              borderRadius: 14,
              padding: 20,
              color: '#6A6E85',
              fontSize: 14,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {data.stats.overdueCount > 0 ? <AlertCircle size={16} /> : <Clock size={16} />}
            No tasks match this view yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {workQueuePaged.items.map((task) => (
              <TaskRow key={task.id} task={task} onOpen={openTaskBoard} />
            ))}
            <div style={{ paddingTop: 6 }}>
              <Pagination
                page={workQueuePaged.page}
                totalPages={workQueuePaged.totalPages}
                total={workQueuePaged.total}
                pageSize={WORK_QUEUE_PAGE_SIZE}
                showWhenSinglePage
                onPageChange={setWorkQueuePage}
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
