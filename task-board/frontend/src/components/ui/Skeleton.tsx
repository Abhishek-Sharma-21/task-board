import type { CSSProperties } from 'react';

interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  borderRadius?: number | string;
  muted?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Single shimmer bone matching the warm neutral TaskBoard design tokens. */
export function Skeleton({
  width = '100%',
  height = 14,
  borderRadius = 8,
  muted = false,
  className = '',
  style,
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton${muted ? ' skeleton-muted' : ''}${className ? ` ${className}` : ''}`}
      style={{
        width,
        height,
        borderRadius,
        flexShrink: 0,
        ...style,
      }}
    />
  );
}

/** Multi-line text skeleton with a slightly shorter trailing line. */
export function SkeletonText({
  lines = 2,
  lineHeight = 13,
  gap = 8,
  lastLineWidth = '64%',
}: {
  lines?: number;
  lineHeight?: number;
  gap?: number;
  lastLineWidth?: string;
}) {
  return (
    <div aria-hidden="true" style={{ display: 'grid', gap }}>
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          height={lineHeight}
          width={idx === lines - 1 && lines > 1 ? lastLineWidth : '100%'}
        />
      ))}
    </div>
  );
}

/** Skeleton nav rows for OrganizationSidebarSection and ProjectSidebarSection. */
export function SidebarNavSkeleton({ count = 3 }: { count?: number }) {
  const widths = ['68%', '56%', '74%', '62%'];
  return (
    <div role="status" aria-busy="true" aria-label="Loading navigation items" style={{ display: 'grid', gap: 2 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="nav"
          style={{ cursor: 'default', pointerEvents: 'none', justifyContent: 'space-between' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <Skeleton width={10} height={10} borderRadius={3} />
            <Skeleton width={widths[idx % widths.length]} height={13} borderRadius={6} />
          </div>
          <Skeleton width={28} height={12} borderRadius={6} />
        </div>
      ))}
    </div>
  );
}

/** Full-viewport app shell skeleton shown while initial auth session restores. */
export function AppShellSkeleton() {
  return (
    <div className="app" role="status" aria-busy="true" aria-label="Loading workspace">
      <aside className="side" aria-hidden="true">
        <div className="brand">
          <Skeleton width={32} height={32} borderRadius={9} />
          <Skeleton width={110} height={18} borderRadius={6} />
        </div>
        <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
          <Skeleton height={38} borderRadius={10} />
          <Skeleton height={38} borderRadius={10} />
        </div>
        <div className="sec">
          <Skeleton width={92} height={10} borderRadius={4} />
        </div>
        <SidebarNavSkeleton count={3} />
        <div className="sec">
          <Skeleton width={68} height={10} borderRadius={4} />
        </div>
        <SidebarNavSkeleton count={3} />
      </aside>
      <main className="main" aria-hidden="true">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'grid', gap: 8 }}>
            <Skeleton width={140} height={12} borderRadius={6} />
            <Skeleton width={240} height={28} borderRadius={8} />
          </div>
          <Skeleton width={124} height={40} borderRadius={10} />
        </div>
        <KanbanColumnsSkeleton columns={4} cardsPerColumn={2} />
      </main>
    </div>
  );
}

/** Skeleton card grid used by project listings and dashboard sections. */
export function CardGridSkeleton({
  count = 4,
  minColWidth = 260,
  label = 'Loading items',
}: {
  count?: number;
  minColWidth?: number;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${minColWidth}px, 1fr))`, gap: 14 }}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          style={{
            background: '#fff',
            border: '1px solid #E7E5E0',
            borderRadius: 14,
            padding: 16,
            display: 'grid',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Skeleton width="62%" height={18} borderRadius={6} />
            <Skeleton width={64} height={22} borderRadius={999} />
          </div>
          <SkeletonText lines={2} lineHeight={12} lastLineWidth="74%" />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
            <Skeleton width={76} height={20} borderRadius={999} />
            <Skeleton width={88} height={12} borderRadius={6} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Skeleton list rows matching OrganizationMembers and ProjectMembersSection. */
export function MembersListSkeleton({
  count = 4,
  label = 'Loading members',
}: {
  count?: number;
  label?: string;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label} style={{ display: 'grid', gap: 10 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 14px',
            border: '1px solid #E7E5E0',
            borderRadius: 12,
            background: '#fff',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
            <Skeleton width={32} height={32} borderRadius="50%" />
            <div style={{ display: 'grid', gap: 6, flex: 1, maxWidth: 260 }}>
              <Skeleton width="58%" height={14} borderRadius={6} />
              <Skeleton width="82%" height={12} borderRadius={6} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Skeleton width={68} height={28} borderRadius={999} />
            <Skeleton width={74} height={32} borderRadius={8} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Skeleton rows matching ReceivedInvitationsPage. */
export function InvitationsListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading invitations" style={{ display: 'grid', gap: 10 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: 16,
            background: '#fff',
            border: '1px solid #E7E5E0',
            borderRadius: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'grid', gap: 7, flex: '1 1 240px', maxWidth: 340 }}>
            <Skeleton width="55%" height={16} borderRadius={6} />
            <Skeleton width="82%" height={12} borderRadius={6} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Skeleton width={76} height={38} borderRadius={10} />
            <Skeleton width={84} height={38} borderRadius={10} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Skeleton columns + task cards matching the 4-column Kanban board layout. */
export function KanbanColumnsSkeleton({
  columns = 4,
  cardsPerColumn = 2,
  label = 'Loading board columns',
}: {
  columns?: number;
  cardsPerColumn?: number;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      style={{
        display: 'flex',
        gap: 16,
        overflowX: 'auto',
        paddingBottom: 16,
        alignItems: 'stretch',
      }}
    >
      {Array.from({ length: columns }).map((_, colIdx) => {
        const cardCount = colIdx === 1 ? Math.max(1, cardsPerColumn - 1) : cardsPerColumn;
        return (
          <div
            key={colIdx}
            className="col"
            style={{
              minWidth: 220,
              flex: '1 1 220px',
              border: '1px solid #E7E5E0',
            }}
          >
            <Skeleton height={4} borderRadius={999} muted />
            <div className="ch" style={{ justifyContent: 'space-between' }}>
              <Skeleton width={colIdx === 1 ? 94 : 74} height={14} borderRadius={6} muted />
              <Skeleton width={26} height={20} borderRadius={999} muted />
            </div>
            {Array.from({ length: cardCount }).map((__, cardIdx) => (
              <div key={cardIdx} className="card" style={{ cursor: 'default' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <Skeleton width={56} height={18} borderRadius={6} />
                  <Skeleton width={40} height={16} borderRadius={6} />
                </div>
                <SkeletonText lines={2} lineHeight={13} lastLineWidth="70%" />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 }}>
                  <Skeleton width={68} height={12} borderRadius={6} />
                  <Skeleton width={24} height={24} borderRadius="50%" />
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** Full-page Kanban skeleton including board header, switcher pills, filter bar, and columns. */
export function KanbanBoardSkeleton({ isEmbedded = false }: { isEmbedded?: boolean }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading boards"
      style={{
        width: '100%',
        padding: isEmbedded ? 0 : '24px 32px',
        maxWidth: 1600,
        margin: '0 auto',
        display: 'grid',
        gap: 18,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {!isEmbedded && <Skeleton width={120} height={38} borderRadius={10} />}
          <div style={{ display: 'grid', gap: 6 }}>
            {!isEmbedded && <Skeleton width={90} height={11} borderRadius={4} />}
            <Skeleton width={190} height={24} borderRadius={8} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Skeleton width={104} height={38} borderRadius={10} />
          <Skeleton width={96} height={38} borderRadius={10} />
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <Skeleton width={180} height={34} borderRadius={8} />
          <Skeleton width={118} height={34} borderRadius={8} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Skeleton width={82} height={36} borderRadius={10} />
          <Skeleton width={98} height={36} borderRadius={10} />
        </div>
      </div>

      <KanbanColumnsSkeleton columns={4} cardsPerColumn={2} />
    </div>
  );
}

/** Page skeleton matching OrganizationDetailsPage. */
export function OrganizationDetailsSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading organization"
      style={{ padding: 24, maxWidth: 920, display: 'grid', gap: 20 }}
    >
      <Skeleton width={76} height={36} borderRadius={10} />
      <div className="panel" style={{ display: 'grid', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
          <div style={{ display: 'grid', gap: 8, flex: 1, maxWidth: 360 }}>
            <Skeleton width={84} height={12} borderRadius={5} />
            <Skeleton width="72%" height={28} borderRadius={8} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Skeleton width={64} height={38} borderRadius={10} />
            <Skeleton width={76} height={38} borderRadius={10} />
          </div>
        </div>
        <SkeletonText lines={2} lineHeight={14} lastLineWidth="52%" />
        <div style={{ display: 'flex', gap: 24 }}>
          <Skeleton width={120} height={14} borderRadius={6} />
          <Skeleton width={140} height={14} borderRadius={6} />
        </div>
      </div>
      <div className="panel" style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Skeleton width={130} height={20} borderRadius={6} />
          <Skeleton width={124} height={38} borderRadius={10} />
        </div>
        <CardGridSkeleton count={3} minColWidth={240} />
      </div>
    </div>
  );
}

/** Page skeleton matching ProjectDetailsPage. */
export function ProjectDetailsSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading project"
      style={{ padding: 24, maxWidth: 1200, display: 'grid', gap: 20 }}
    >
      <Skeleton width={160} height={36} borderRadius={10} />
      <div className="panel" style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
          <div style={{ display: 'grid', gap: 8, flex: 1, maxWidth: 420 }}>
            <Skeleton width={160} height={12} borderRadius={5} />
            <Skeleton width="66%" height={28} borderRadius={8} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Skeleton width={72} height={26} borderRadius={999} />
            <Skeleton width={66} height={26} borderRadius={999} />
          </div>
        </div>
        <SkeletonText lines={2} lineHeight={14} lastLineWidth="48%" />
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Skeleton width={118} height={38} borderRadius={999} />
        <Skeleton width={104} height={38} borderRadius={999} />
        <Skeleton width={94} height={38} borderRadius={999} />
        <Skeleton width={92} height={38} borderRadius={999} />
      </div>
      <div className="panel">
        <KanbanBoardSkeleton isEmbedded />
      </div>
    </div>
  );
}

/** List row skeletons matching TasksPage. */
export function TasksListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading tasks" style={{ display: 'grid', gap: 10 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '14px 16px',
            border: '1px solid #E7E5DF',
            borderRadius: 12,
            background: '#fff',
          }}
        >
          <div style={{ display: 'grid', gap: 7, flex: 1, maxWidth: 460 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Skeleton width={62} height={20} borderRadius={999} />
              <Skeleton width="58%" height={15} borderRadius={6} />
            </div>
            <Skeleton width="38%" height={12} borderRadius={6} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Skeleton width={76} height={24} borderRadius={999} />
            <Skeleton width={26} height={26} borderRadius="50%" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Workspace overview skeleton matching AllTasksPage dashboard. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading workspace dashboard" style={{ display: 'grid', gap: 24 }}>
      <div style={{ display: 'grid', gap: 12 }}>
        <Skeleton width={180} height={20} borderRadius={6} />
        <CardGridSkeleton count={3} minColWidth={260} />
      </div>
      <div style={{ display: 'grid', gap: 12 }}>
        <Skeleton width={160} height={20} borderRadius={6} />
        <CardGridSkeleton count={3} minColWidth={260} />
      </div>
      <div style={{ display: 'grid', gap: 12 }}>
        <Skeleton width={150} height={20} borderRadius={6} />
        <TasksListSkeleton count={4} />
      </div>
    </div>
  );
}

/** Calendar skeleton matching WorkspaceCalendarPage + React Big Schedule month grid. */
export function CalendarSkeleton() {
  const eventCells = new Set([2, 4, 8, 9, 13, 17, 21, 24, 29]);
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading calendar"
      style={{ display: 'grid', gap: 18, maxWidth: 1240 }}
    >
      {/* Header matching WorkspaceCalendarPage */}
      <div
        aria-hidden="true"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'grid', gap: 8 }}>
          <Skeleton width={130} height={11} borderRadius={4} />
          <Skeleton width={230} height={28} borderRadius={8} />
          <Skeleton width={380} height={13} borderRadius={6} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Skeleton width={88} height={26} borderRadius={999} />
          <Skeleton width={96} height={26} borderRadius={999} />
        </div>
      </div>

      {/* Calendar surface matching React Big Schedule */}
      <div
        aria-hidden="true"
        className="panel"
        style={{
          padding: 16,
          background: '#FFFFFF',
          borderRadius: 16,
          border: '1px solid #E7E5DF',
          display: 'grid',
          gap: 14,
        }}
      >
        {/* Toolbar row: Prev/Next/Today | Month title | Segmented view tabs */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Skeleton width={28} height={28} borderRadius={6} />
            <Skeleton width={28} height={28} borderRadius={6} />
            <Skeleton width={64} height={28} borderRadius={6} />
          </div>
          <Skeleton width={140} height={22} borderRadius={6} />
          <Skeleton width={260} height={32} borderRadius={8} />
        </div>

        {/* 7-column day-of-week header + 5-week calendar grid */}
        <div
          style={{
            border: '1px solid #E7E5DF',
            borderRadius: 10,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              borderBottom: '1px solid #E7E5DF',
              background: '#FAF9F7',
            }}
          >
            {Array.from({ length: 7 }).map((_, dayIdx) => (
              <div
                key={dayIdx}
                style={{
                  padding: '8px 6px',
                  display: 'flex',
                  justifyContent: 'center',
                  borderRight: dayIdx < 6 ? '1px solid #E7E5DF' : undefined,
                }}
              >
                <Skeleton width={28} height={11} borderRadius={4} />
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            }}
          >
            {Array.from({ length: 35 }).map((_, cellIdx) => (
              <div
                key={cellIdx}
                style={{
                  minHeight: 92,
                  padding: 8,
                  borderRight: cellIdx % 7 < 6 ? '1px solid #F0EEEA' : undefined,
                  borderBottom: cellIdx < 28 ? '1px solid #F0EEEA' : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Skeleton width={18} height={14} borderRadius={4} muted />
                </div>
                {eventCells.has(cellIdx) && (
                  <Skeleton width="88%" height={18} borderRadius={5} />
                )}
                {cellIdx % 11 === 0 && (
                  <Skeleton width="66%" height={18} borderRadius={5} muted />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
