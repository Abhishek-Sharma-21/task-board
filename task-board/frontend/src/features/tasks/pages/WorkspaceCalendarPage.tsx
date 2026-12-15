import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar as CalendarIcon } from 'lucide-react';
import { Calendar, type CalendarEvent, type EventClickInfo } from 'react-big-schedule';
import rbsStyles from 'react-big-schedule/dist/css/style.css?raw';
import { Pagination } from '../../../components/ui/Pagination';
import { CalendarSkeleton, UnscheduledTasksSkeleton } from '../../../components/ui/Skeleton';
import { runSummarySwr } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { tasksApi } from '../api/tasks.api';
import { COLUMN_TYPE_CONFIG, PRIORITY_CONFIG, getTaskBoardPath } from '../components/task-ui.utils';
import type { MyTaskItem, TaskPaginationMeta } from '../types/task.types';

interface WorkspaceCalendarPageProps {
  scope: 'organization' | 'personal';
}

function toDayString(isoOrDate: string): string {
  return isoOrDate.slice(0, 10);
}

function getEventColor(task: MyTaskItem): string {
  if (task.columnType === 'DONE') return '#16A34A';
  switch (task.priority) {
    case 'Urgent':
      return '#DC2626';
    case 'High':
      return '#EA580C';
    case 'Medium':
      return '#4F46E5';
    case 'Low':
      return '#0D9488';
    default:
      return '#4F46E5';
  }
}

const UNSCHEDULED_PAGE_SIZE = 10;

export function WorkspaceCalendarPage({ scope }: WorkspaceCalendarPageProps) {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.accessToken);
  const { memberships, selectedOrganizationId } = useOrganizationStore();
  const activeMembership =
    memberships.find((m) => m.organization.id === selectedOrganizationId) ?? memberships[0] ?? null;
  const activeOrgId = activeMembership?.organization.id;

  const [scheduledTasks, setScheduledTasks] = useState<MyTaskItem[]>([]);
  const [unscheduledTasks, setUnscheduledTasks] = useState<MyTaskItem[]>([]);
  const [unscheduledMeta, setUnscheduledMeta] = useState<TaskPaginationMeta>({
    total: 0,
    page: 1,
    limit: UNSCHEDULED_PAGE_SIZE,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [unscheduledLoading, setUnscheduledLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unscheduledPage, setUnscheduledPage] = useState(1);

  useEffect(() => {
    setUnscheduledPage(1);
  }, [scope, activeOrgId]);

  useEffect(() => {
    const styleId = 'react-big-schedule-css';
    if (!document.getElementById(styleId)) {
      const styleEl = document.createElement('style');
      styleEl.id = styleId;
      styleEl.textContent = rbsStyles;
      document.head.appendChild(styleEl);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    const filter =
      scope === 'personal'
        ? { workspaceType: 'PERSONAL' as const, scheduled: 'scheduled' as const }
        : activeOrgId
          ? {
              organizationId: activeOrgId,
              workspaceType: 'ORGANIZATION' as const,
              scheduled: 'scheduled' as const,
            }
          : { workspaceType: 'ORGANIZATION' as const, scheduled: 'scheduled' as const };
    const cacheKey = `calendar-sched:${token ?? 'anon'}:${scope}:${activeOrgId ?? 'ALL'}`;

    runSummarySwr<MyTaskItem[]>(
      cacheKey,
      () => tasksApi.listMy(token, filter),
      {
        isCancelled: () => cancelled,
        onData: (res) => setScheduledTasks(res),
        onLoadingChange: (isLoading) => setLoading(isLoading),
        onError: (err) =>
          setError(err instanceof Error ? err.message : 'Failed to load calendar tasks'),
      },
    );

    return () => {
      cancelled = true;
    };
  }, [token, scope, activeOrgId]);

  useEffect(() => {
    let cancelled = false;
    const filter =
      scope === 'personal'
        ? {
            workspaceType: 'PERSONAL' as const,
            scheduled: 'unscheduled' as const,
            page: unscheduledPage,
            limit: UNSCHEDULED_PAGE_SIZE,
          }
        : activeOrgId
          ? {
              organizationId: activeOrgId,
              workspaceType: 'ORGANIZATION' as const,
              scheduled: 'unscheduled' as const,
              page: unscheduledPage,
              limit: UNSCHEDULED_PAGE_SIZE,
            }
          : {
              workspaceType: 'ORGANIZATION' as const,
              scheduled: 'unscheduled' as const,
              page: unscheduledPage,
              limit: UNSCHEDULED_PAGE_SIZE,
            };
    const cacheKey = `calendar-unsched:${token ?? 'anon'}:${scope}:${activeOrgId ?? 'ALL'}:${unscheduledPage}`;

    runSummarySwr<{ data: MyTaskItem[]; pagination: TaskPaginationMeta }>(
      cacheKey,
      () => tasksApi.listMyPaged(token, filter),
      {
        isCancelled: () => cancelled,
        onData: (res) => {
          setUnscheduledTasks(res.data);
          setUnscheduledMeta(res.pagination);
        },
        onLoadingChange: (isLoading) => setUnscheduledLoading(isLoading),
        onError: () => {
          // Non-fatal fallback; calendar grid still renders
        },
      },
    );

    return () => {
      cancelled = true;
    };
  }, [token, scope, activeOrgId, unscheduledPage]);

  const { events, fallbackUnscheduled } = useMemo(() => {
    const scheduledEvents: CalendarEvent[] = [];
    const noDateList: MyTaskItem[] = [];

    for (const t of scheduledTasks) {
      const startRaw = t.startDate ?? t.dueDate;
      const endRaw = t.dueDate ?? t.startDate;
      if (!startRaw || !endRaw) {
        noDateList.push(t);
        continue;
      }
      scheduledEvents.push({
        id: t.id,
        title: `${t.title} · ${t.projectName}`,
        start: toDayString(startRaw),
        end: toDayString(endRaw),
        allDay: true,
        color: getEventColor(t),
        textColor: '#FFFFFF',
        extendedProps: { task: t },
      });
    }

    return { events: scheduledEvents, fallbackUnscheduled: noDateList };
  }, [scheduledTasks]);

  function handleEventClick(info: EventClickInfo) {
    const task = info.event.extendedProps?.task as MyTaskItem | undefined;
    if (!task) return;
    navigate(getTaskBoardPath(task));
  }

  const usingFallbackUnscheduled =
    unscheduledMeta.total === 0 && unscheduledTasks.length === 0 && fallbackUnscheduled.length > 0;
  const totalUnscheduledCount = usingFallbackUnscheduled
    ? fallbackUnscheduled.length
    : unscheduledMeta.total;
  const totalUnscheduledPages = usingFallbackUnscheduled
    ? Math.max(1, Math.ceil(fallbackUnscheduled.length / UNSCHEDULED_PAGE_SIZE))
    : unscheduledMeta.totalPages;
  const currentUnscheduledPage = Math.min(unscheduledPage, totalUnscheduledPages);
  const paginatedUnscheduled = usingFallbackUnscheduled
    ? fallbackUnscheduled.slice(
        (currentUnscheduledPage - 1) * UNSCHEDULED_PAGE_SIZE,
        currentUnscheduledPage * UNSCHEDULED_PAGE_SIZE,
      )
    : unscheduledTasks;

  if (loading) {
    return <CalendarSkeleton />;
  }

  return (
    <div style={{ display: 'grid', gap: 18, maxWidth: 1240 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="crumb" style={{ textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 11 }}>
            {scope === 'personal' ? 'Personal Workspace' : activeMembership?.organization.name ?? 'Organization'}
          </div>
          <h1 className="title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CalendarIcon size={24} color="#4F46E5" />
            {scope === 'personal' ? 'Personal Calendar' : 'Team Calendar'}
          </h1>
          <div className="muted" style={{ marginTop: 4 }}>
            Interactive monthly, weekly, and agenda schedule powered by React Big Schedule. Click any task to open its board.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
          <span className="pill">{events.length} scheduled</span>
          <span className="pill">{totalUnscheduledCount} unscheduled</span>
        </div>
      </div>

      {error && <div style={{ color: '#B91C1C', fontSize: 14 }}>{error}</div>}

      <div
        className="panel"
        style={{
          position: 'relative',
          zIndex: 0,
          isolation: 'isolate',
          padding: 16,
          background: '#FFFFFF',
          borderRadius: 16,
          border: '1px solid #E7E5DF',
        }}
      >
        <Calendar
          events={events}
          initialView="dayGridMonth"
          views={['dayGridMonth', 'dayGridWeek', 'listMonth', 'listWeek']}
          theme="light"
          look="tailwind"
          palette="indigo"
          height={640}
          dayMaxEvents={3}
          onEventClick={handleEventClick}
        />
      </div>

      {unscheduledLoading && <UnscheduledTasksSkeleton />}

      {!unscheduledLoading && totalUnscheduledCount > 0 && (
        <section
          style={{
            background: '#fff',
            border: '1px solid #E7E5DF',
            borderRadius: 14,
            padding: 18,
            display: 'grid',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Unscheduled Tasks</h2>
            <span className="pill">{totalUnscheduledCount}</span>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {paginatedUnscheduled.map((t) => {
              const p = PRIORITY_CONFIG[t.priority];
              const c = COLUMN_TYPE_CONFIG[t.columnType];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate(getTaskBoardPath(t))}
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
                  <div style={{ display: 'grid', gap: 2 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>{t.title}</div>
                    <div style={{ fontSize: 12, color: '#6A6E85' }}>
                      {t.projectName} · {t.boardName}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 999, background: c.bg, color: c.color }}>
                      {t.columnName}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 999, background: p.bg, color: p.color }}>
                      {p.label}
                    </span>
                  </div>
                </button>
              );
            })}
            <div style={{ paddingTop: 6 }}>
              <Pagination
                page={currentUnscheduledPage}
                totalPages={totalUnscheduledPages}
                total={totalUnscheduledCount}
                pageSize={UNSCHEDULED_PAGE_SIZE}
                disabled={unscheduledLoading}
                showWhenSinglePage
                onPageChange={setUnscheduledPage}
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
