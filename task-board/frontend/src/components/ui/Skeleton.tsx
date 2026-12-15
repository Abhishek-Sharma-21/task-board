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

/** Skeleton nav rows for the Sidebar.tsx Organization/Personal/Management sections. */
export function SidebarNavSkeleton({
  count = 3,
  showTrailingPill = true,
}: {
  count?: number;
  showTrailingPill?: boolean;
}) {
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
            <Skeleton width={14} height={14} borderRadius={4} />
            <Skeleton width={widths[idx % widths.length]} height={13} borderRadius={6} />
          </div>
          {showTrailingPill && <Skeleton width={28} height={12} borderRadius={6} />}
        </div>
      ))}
    </div>
  );
}

/** Full-viewport app shell skeleton shown while initial auth session restores.
 *  Mirrors Sidebar.tsx (brand, top nav, Organization select + 6 rows + create,
 *  Personal 5 rows, Management 2 rows, user/logout footer) and AppLayout's
 *  bell-only Header. The main body is intentionally generic because the
 *  destination route is not known yet while the session restores. */
export function AppShellSkeleton() {
  return (
    <div className="app" role="status" aria-busy="true" aria-label="Loading workspace">
      <aside className="side" aria-hidden="true" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="brand">
          <Skeleton width={32} height={32} borderRadius={9} />
          <Skeleton width={110} height={18} borderRadius={6} />
        </div>
        <div className="nav" style={{ cursor: 'default', pointerEvents: 'none' }}>
          <Skeleton width={14} height={14} borderRadius={4} />
          <Skeleton width="52%" height={13} borderRadius={6} />
        </div>
        <div className="sec">
          <Skeleton width={92} height={10} borderRadius={4} />
        </div>
        <Skeleton height={38} borderRadius={10} />
        <SidebarNavSkeleton count={6} showTrailingPill={false} />
        <Skeleton height={38} borderRadius={10} style={{ marginTop: 6 }} />
        <div className="sec">
          <Skeleton width={68} height={10} borderRadius={4} />
        </div>
        <SidebarNavSkeleton count={5} />
        <div className="sec">
          <Skeleton width={96} height={10} borderRadius={4} />
        </div>
        <SidebarNavSkeleton count={2} showTrailingPill={false} />
        <div style={{ marginTop: 'auto', display: 'grid', gap: 10, paddingTop: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Skeleton width={32} height={32} borderRadius="50%" />
            <div style={{ display: 'grid', gap: 6, flex: 1 }}>
              <Skeleton width="64%" height={13} borderRadius={6} />
              <Skeleton width="84%" height={11} borderRadius={5} />
            </div>
          </div>
          <Skeleton height={38} borderRadius={10} />
        </div>
      </aside>
      <main className="main" aria-hidden="true">
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', minHeight: 40 }}>
          <Skeleton width={36} height={36} borderRadius="50%" />
        </div>
        <div style={{ display: 'grid', gap: 24, marginTop: 8 }}>
          <div style={{ display: 'grid', gap: 8 }}>
            <Skeleton width={140} height={12} borderRadius={6} />
            <Skeleton width={240} height={28} borderRadius={8} />
            <Skeleton width={340} height={13} borderRadius={6} />
          </div>
          <CardGridSkeleton count={3} variant="compact" label="Loading workspace content" />
          <TasksListSkeleton count={3} />
        </div>
      </main>
    </div>
  );
}

/** Skeleton card grid used by project listings and dashboard sections.
 *  `project` mirrors ProjectCard (title, 2-line description, status+priority
 *  pills, Start/Due grid, action row); `compact` mirrors the smaller
 *  SharedWithMe / MySpace project cards; `board` mirrors AllTasksPage board
 *  cards (title, progress bar, meta). */
export function CardGridSkeleton({
  count = 4,
  minColWidth = 260,
  label = 'Loading items',
  variant = 'project',
}: {
  count?: number;
  minColWidth?: number;
  label?: string;
  variant?: 'project' | 'compact' | 'board';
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
            alignContent: 'start',
          }}
        >
          {variant === 'project' ? (
            <>
              <Skeleton width="62%" height={18} borderRadius={6} />
              <SkeletonText lines={2} lineHeight={12} lastLineWidth="74%" />
              <div style={{ display: 'flex', gap: 8 }}>
                <Skeleton width={68} height={22} borderRadius={999} />
                <Skeleton width={68} height={22} borderRadius={999} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={{ display: 'grid', gap: 6 }}>
                  <Skeleton width={44} height={11} borderRadius={5} muted />
                  <Skeleton width="72%" height={13} borderRadius={6} />
                </div>
                <div style={{ display: 'grid', gap: 6 }}>
                  <Skeleton width={44} height={11} borderRadius={5} muted />
                  <Skeleton width="72%" height={13} borderRadius={6} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
                <Skeleton width={76} height={36} borderRadius={10} />
                <Skeleton width={64} height={36} borderRadius={10} />
                <Skeleton width={64} height={36} borderRadius={10} />
              </div>
            </>
          ) : variant === 'board' ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Skeleton width="56%" height={18} borderRadius={6} />
                <Skeleton width={26} height={20} borderRadius={999} />
              </div>
              <Skeleton height={8} borderRadius={999} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Skeleton width={76} height={20} borderRadius={999} />
                <Skeleton width={88} height={12} borderRadius={6} />
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Skeleton width={64} height={22} borderRadius={999} />
                <Skeleton width={60} height={22} borderRadius={999} />
              </div>
              <Skeleton width="68%" height={18} borderRadius={6} />
              <Skeleton width="88%" height={13} borderRadius={6} />
              <Skeleton width="72%" height={12} borderRadius={6} />
              <Skeleton width={120} height={12} borderRadius={6} />
            </>
          )}
        </div>
      ))}
    </div>
  );
}

/** Skeleton list rows matching ProjectMembersSection (`project`: avatar +
 *  name/email + role pill + Change role + Remove) and OrganizationMembers
 *  (`organization`: no avatar, name + `email · role` line, role select +
 *  Remove-shaped trailing cluster). */
export function MembersListSkeleton({
  count = 4,
  label = 'Loading members',
  variant = 'project',
}: {
  count?: number;
  label?: string;
  variant?: 'project' | 'organization';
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
            {variant === 'project' && <Skeleton width={32} height={32} borderRadius="50%" />}
            <div style={{ display: 'grid', gap: 6, flex: 1, maxWidth: 260 }}>
              <Skeleton width="58%" height={14} borderRadius={6} />
              <Skeleton width="82%" height={12} borderRadius={6} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {variant === 'project' ? (
              <>
                <Skeleton width={68} height={28} borderRadius={999} />
                <Skeleton width={74} height={32} borderRadius={8} />
              </>
            ) : (
              <>
                <Skeleton width={110} height={36} borderRadius={10} />
                <Skeleton width={70} height={36} borderRadius={10} />
              </>
            )}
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
      {Array.from({ length: columns }).map((_, colIdx) => (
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
          {/* KanbanColumn header: name + count pill left, type-label pill right */}
          <div className="ch" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Skeleton width={colIdx === 1 ? 94 : 74} height={14} borderRadius={6} muted />
              <Skeleton width={26} height={20} borderRadius={999} muted />
            </div>
            <Skeleton width={52} height={20} borderRadius={999} muted />
          </div>
          {Array.from({ length: cardsPerColumn }).map((__, cardIdx) => (
            <div key={cardIdx} className="card" style={{ cursor: 'default' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <Skeleton width={56} height={18} borderRadius={6} />
                <Skeleton width={40} height={16} borderRadius={6} />
              </div>
              <SkeletonText lines={2} lineHeight={13} lastLineWidth="70%" />
              {/* TaskCard footer: due/estimate meta, assignees, Assign button */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Skeleton width={68} height={12} borderRadius={6} />
                  <Skeleton width={44} height={12} borderRadius={6} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div style={{ display: 'flex' }}>
                    <Skeleton width={24} height={24} borderRadius="50%" />
                    <Skeleton width={24} height={24} borderRadius="50%" style={{ marginLeft: -8 }} />
                  </div>
                  <Skeleton width={60} height={28} borderRadius={8} />
                </div>
              </div>
            </div>
          ))}
          {/* KanbanColumn dashed "Add task" footer */}
          <div
            style={{
              border: '1.5px dashed #DDDBD3',
              borderRadius: 10,
              minHeight: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Skeleton width={86} height={13} borderRadius={6} muted />
          </div>
        </div>
      ))}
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

      {/* BoardPage filter toolbar: bordered panel dominated by a wide search input */}
      <div
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          flexWrap: 'wrap',
          background: '#FAF9F6',
          border: '1px solid #E7E5E0',
          borderRadius: 12,
          padding: 10,
        }}
      >
        <div style={{ flex: '1 1 280px', minWidth: 220 }}>
          <Skeleton height={38} borderRadius={10} />
        </div>
        <Skeleton width={150} height={38} borderRadius={10} />
        <Skeleton width={130} height={38} borderRadius={10} />
        <Skeleton width={82} height={36} borderRadius={10} />
        <Skeleton width={98} height={36} borderRadius={10} />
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
        <div style={{ display: 'grid', gap: 8, flex: 1, maxWidth: 360 }}>
          <Skeleton width={84} height={12} borderRadius={5} />
          <Skeleton width="72%" height={28} borderRadius={8} />
        </div>
        <SkeletonText lines={2} lineHeight={14} lastLineWidth="52%" />
        <div style={{ display: 'flex', gap: 24 }}>
          <Skeleton width={120} height={14} borderRadius={6} />
          <Skeleton width={140} height={14} borderRadius={6} />
        </div>
      </div>
      {/* OrganizationMembers panel sits between details and projects on the real page */}
      <div className="panel" style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Skeleton width={130} height={20} borderRadius={6} />
          <Skeleton width={96} height={22} borderRadius={999} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <Skeleton height={38} borderRadius={10} />
          </div>
          <Skeleton width={96} height={38} borderRadius={10} />
        </div>
        <MembersListSkeleton count={3} variant="organization" label="Loading organization members" />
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
        {/* Start / Due / Created meta grid under the description */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} style={{ display: 'grid', gap: 6 }}>
              <Skeleton width={52} height={11} borderRadius={5} muted />
              <Skeleton width="70%" height={14} borderRadius={6} />
            </div>
          ))}
        </div>
      </div>
      {/* Tab row: board chips + dashed New Board + divider + My Tasks/Chat/Files/Settings/Members */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Skeleton width={118} height={38} borderRadius={999} />
        <Skeleton width={104} height={38} borderRadius={999} />
        <Skeleton width={104} height={38} borderRadius={999} />
        <div
          style={{
            width: 118,
            height: 38,
            borderRadius: 999,
            border: '1.5px dashed #DDDBD3',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Skeleton width={76} height={13} borderRadius={6} muted />
        </div>
        <Skeleton width={1} height={28} borderRadius={999} muted />
        <Skeleton width={94} height={38} borderRadius={999} />
        <Skeleton width={80} height={38} borderRadius={999} />
        <Skeleton width={80} height={38} borderRadius={999} />
        <Skeleton width={104} height={38} borderRadius={999} />
        <Skeleton width={102} height={38} borderRadius={999} />
      </div>
      <div className="panel">
        <KanbanBoardSkeleton isEmbedded />
      </div>
    </div>
  );
}

/** List row skeletons matching TasksPage list rows (title then priority pill,
 *  optional description, due chip + assignee avatars + Assign button) and,
 *  with `variant="workspace"`, WorkspaceTasksViewPage rows (title +
 *  `project · board` subline, column pill + priority pill + due date). */
export function TasksListSkeleton({
  count = 5,
  variant = 'task',
}: {
  count?: number;
  variant?: 'task' | 'workspace';
}) {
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
              {variant === 'task' ? (
                <>
                  <Skeleton width="58%" height={15} borderRadius={6} />
                  <Skeleton width={62} height={20} borderRadius={999} />
                </>
              ) : (
                <Skeleton width="58%" height={15} borderRadius={6} />
              )}
            </div>
            <Skeleton width="38%" height={12} borderRadius={6} />
          </div>
          {variant === 'task' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Skeleton width={76} height={24} borderRadius={999} />
              <div style={{ display: 'flex' }}>
                <Skeleton width={26} height={26} borderRadius="50%" />
                <Skeleton width={26} height={26} borderRadius="50%" style={{ marginLeft: -9 }} />
              </div>
              <Skeleton width={64} height={32} borderRadius={8} />
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Skeleton width={76} height={24} borderRadius={999} />
              <Skeleton width={68} height={24} borderRadius={999} />
              <Skeleton width={56} height={13} borderRadius={6} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Generic workspace-overview skeleton: page header, KPI strip, two-column
 *  progress panels, then task rows. Page-specific pages should prefer
 *  OverallDashboardSkeleton / MySpaceSkeleton / AllTasksSkeleton below. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading workspace dashboard" style={{ display: 'grid', gap: 24 }}>
      <div style={{ display: 'grid', gap: 8 }}>
        <Skeleton width={150} height={12} borderRadius={5} />
        <Skeleton width={240} height={28} borderRadius={8} />
        <Skeleton width={360} height={13} borderRadius={6} />
      </div>
      <KpiStripSkeleton count={5} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
        <ProgressPanelSkeleton />
        <ProgressPanelSkeleton />
      </div>
      <div style={{ display: 'grid', gap: 12 }}>
        <Skeleton width={150} height={20} borderRadius={6} />
        <TasksListSkeleton count={4} variant="workspace" />
      </div>
    </div>
  );
}

/** KPI stat panels (label + big value + subline) used by dashboard pages. */
export function KpiStripSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12 }}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          style={{
            background: '#fff',
            border: '1px solid #E7E5DF',
            borderRadius: 14,
            padding: 16,
            display: 'grid',
            gap: 8,
          }}
        >
          <Skeleton width={84} height={12} borderRadius={6} muted />
          <Skeleton width={52} height={26} borderRadius={7} />
          <Skeleton width="68%" height={12} borderRadius={6} muted />
        </div>
      ))}
    </div>
  );
}

/** Panel with heading + pill, a progress bar, and a few workspace rows. */
export function ProgressPanelSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div
      aria-hidden="true"
      className="panel"
      style={{ display: 'grid', gap: 14, alignContent: 'start' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Skeleton width={170} height={18} borderRadius={6} />
        <Skeleton width={76} height={22} borderRadius={999} />
      </div>
      <Skeleton height={8} borderRadius={999} />
      <div style={{ display: 'grid', gap: 10 }}>
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <Skeleton width="44%" height={13} borderRadius={6} />
            <Skeleton width={56} height={20} borderRadius={999} />
          </div>
        ))}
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
                // 5 rows x ~108px + weekday header + toolbar approximates the
                // real calendar's fixed 640px height (WorkspaceCalendarPage).
                minHeight: 108,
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
              {/* dayMaxEvents={3}: busy cells show up to 3 event bars */}
              {eventCells.has(cellIdx) && <Skeleton width="88%" height={18} borderRadius={5} />}
              {eventCells.has(cellIdx) && cellIdx % 3 === 0 && (
                <Skeleton width="72%" height={18} borderRadius={5} />
              )}
              {cellIdx === 9 && <Skeleton width="88%" height={18} borderRadius={5} />}
              {cellIdx === 9 && <Skeleton width="64%" height={18} borderRadius={5} muted />}
              {cellIdx % 11 === 0 && <Skeleton width="66%" height={18} borderRadius={5} muted />}
            </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Crumb + title + subtitle header row shared by most list pages. */
export function PageHeaderSkeleton({ actions = 1 }: { actions?: number }) {
  return (
    <div
      aria-hidden="true"
      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}
    >
      <div style={{ display: 'grid', gap: 8 }}>
        <Skeleton width={130} height={11} borderRadius={4} />
        <Skeleton width={230} height={28} borderRadius={8} />
        <Skeleton width={340} height={13} borderRadius={6} />
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        {Array.from({ length: actions }).map((_, idx) => (
          <Skeleton key={idx} width={idx === actions - 1 ? 110 : 88} height={38} borderRadius={10} />
        ))}
      </div>
    </div>
  );
}

/** Generic full-page fallback: header + card grid + task rows. */
export function PageSkeleton({ label = 'Loading page' }: { label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} style={{ display: 'grid', gap: 20, maxWidth: 1200 }}>
      <PageHeaderSkeleton />
      <CardGridSkeleton count={3} variant="compact" label="Loading items" />
      <TasksListSkeleton count={3} variant="workspace" />
    </div>
  );
}

/** Landing page skeleton (hero + feature grid) for the '/' lazy route. */
export function LandingSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading landing page" style={{ display: 'grid', gap: 28 }}>
      <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Skeleton width={32} height={32} borderRadius={9} />
          <Skeleton width={110} height={18} borderRadius={6} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Skeleton width={88} height={38} borderRadius={10} />
          <Skeleton width={110} height={38} borderRadius={10} />
        </div>
      </div>
      <div aria-hidden="true" style={{ display: 'grid', gap: 14, justifyItems: 'center', padding: '32px 16px' }}>
        <Skeleton width={150} height={22} borderRadius={999} />
        <Skeleton width="min(560px, 80%)" height={38} borderRadius={10} />
        <Skeleton width="min(440px, 70%)" height={38} borderRadius={10} />
        <Skeleton width="min(520px, 76%)" height={16} borderRadius={7} />
        <div style={{ display: 'flex', gap: 10 }}>
          <Skeleton width={150} height={48} borderRadius={12} />
          <Skeleton width={150} height={48} borderRadius={12} />
        </div>
      </div>
      <CardGridSkeleton count={3} variant="compact" label="Loading features" />
    </div>
  );
}

/** Centered-card skeleton for Login / VerifyEmail (PublicOnlyRoute + lazy auth routes). */
export function AuthCardSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading sign in"
      style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}
    >
      <div
        aria-hidden="true"
        className="panel"
        style={{ width: '100%', maxWidth: 460, padding: 32, display: 'grid', gap: 16 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Skeleton width={34} height={34} borderRadius={9} />
          <Skeleton width={130} height={18} borderRadius={6} />
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          <Skeleton width={190} height={24} borderRadius={7} />
          <Skeleton width={260} height={13} borderRadius={6} />
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          <Skeleton width={70} height={12} borderRadius={5} />
          <Skeleton height={46} borderRadius={10} />
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          <Skeleton width={70} height={12} borderRadius={5} />
          <Skeleton height={46} borderRadius={10} />
        </div>
        <Skeleton height={48} borderRadius={10} />
        <Skeleton width="62%" height={13} borderRadius={6} style={{ justifySelf: 'center' }} />
      </div>
    </div>
  );
}

/** Form-field skeleton rows (label + input) for settings panels. */
function FormFieldSkeleton({ height = 42, lines = 1 }: { height?: number; lines?: number }) {
  return (
    <div aria-hidden="true" style={{ display: 'grid', gap: 6 }}>
      <Skeleton width={110} height={12} borderRadius={5} muted />
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton key={idx} height={height} borderRadius={10} />
      ))}
    </div>
  );
}

/** Settings page skeleton. `central` = header + 2-column Personal/Organization
 *  form panels; `personal` = header + single form panel + notification banner. */
export function SettingsPageSkeleton({ variant = 'personal' }: { variant?: 'central' | 'personal' }) {
  if (variant === 'central') {
    return (
      <div role="status" aria-busy="true" aria-label="Loading settings" style={{ display: 'grid', gap: 20, maxWidth: 1320 }}>
        <PageHeaderSkeleton actions={0} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20, alignItems: 'start' }}>
          <div className="panel" style={{ display: 'grid', gap: 14 }}>
            <Skeleton width={150} height={18} borderRadius={6} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Skeleton width={38} height={38} borderRadius="50%" />
              <div style={{ display: 'grid', gap: 6, flex: 1 }}>
                <Skeleton width="52%" height={14} borderRadius={6} />
                <Skeleton width="68%" height={12} borderRadius={6} />
              </div>
            </div>
            <FormFieldSkeleton />
            <FormFieldSkeleton height={84} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Skeleton width={110} height={26} borderRadius={999} />
              <Skeleton width={104} height={38} borderRadius={10} />
            </div>
          </div>
          <div className="panel" style={{ display: 'grid', gap: 14 }}>
            <Skeleton width={170} height={18} borderRadius={6} />
            <FormFieldSkeleton />
            <FormFieldSkeleton />
            <FormFieldSkeleton height={84} />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Skeleton width={104} height={38} borderRadius={10} />
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div role="status" aria-busy="true" aria-label="Loading personal settings" style={{ display: 'grid', gap: 20, maxWidth: 720 }}>
      <PageHeaderSkeleton actions={0} />
      <div className="panel" style={{ display: 'grid', gap: 14, padding: 24 }}>
        <Skeleton width={150} height={18} borderRadius={6} />
        <FormFieldSkeleton />
        <FormFieldSkeleton height={84} />
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Skeleton width={120} height={40} borderRadius={10} />
        </div>
      </div>
      <div className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'grid', gap: 7 }}>
          <Skeleton width={240} height={15} borderRadius={6} />
          <Skeleton width={300} height={13} borderRadius={6} />
        </div>
        <Skeleton width={180} height={38} borderRadius={999} />
      </div>
    </div>
  );
}

/** WorkspaceProjectsPage / SharedWithMePage skeleton: header + project card grid. */
export function ProjectsPageSkeleton({ variant = 'project' }: { variant?: 'project' | 'compact' }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading projects" style={{ display: 'grid', gap: 18, maxWidth: 1200 }}>
      <PageHeaderSkeleton />
      <CardGridSkeleton count={6} variant={variant} label="Loading projects" />
    </div>
  );
}

/** WorkspaceTasksViewPage skeleton: header + search/filter row + workspace task rows. */
export function WorkspaceTasksSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading workspace tasks" style={{ display: 'grid', gap: 18, maxWidth: 1120 }}>
      <div
        aria-hidden="true"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}
      >
        <div style={{ display: 'grid', gap: 8 }}>
          <Skeleton width={150} height={11} borderRadius={4} />
          <Skeleton width={190} height={28} borderRadius={8} />
          <Skeleton width={300} height={13} borderRadius={6} />
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Skeleton width={220} height={38} borderRadius={10} />
          <Skeleton width={140} height={38} borderRadius={10} />
          <Skeleton width={130} height={38} borderRadius={10} />
          <Skeleton width={104} height={38} borderRadius={10} />
        </div>
      </div>
      <TasksListSkeleton count={6} variant="workspace" />
    </div>
  );
}

/** MySpacePage skeleton: header, 6 stat cards, projects grid, Work Queue chips + rows. */
export function MySpaceSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading My Space" style={{ display: 'grid', gap: 20, maxWidth: 1200 }}>
      <PageHeaderSkeleton />
      <KpiStripSkeleton count={6} />
      <div style={{ display: 'grid', gap: 12 }}>
        <Skeleton width={210} height={20} borderRadius={6} />
        <CardGridSkeleton count={3} minColWidth={240} variant="compact" label="Loading personal projects" />
      </div>
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Skeleton width={170} height={20} borderRadius={6} />
          <div style={{ display: 'flex', gap: 8 }}>
            <Skeleton width={96} height={32} borderRadius={999} />
            <Skeleton width={96} height={32} borderRadius={999} />
            <Skeleton width={130} height={32} borderRadius={999} />
          </div>
        </div>
        <TasksListSkeleton count={5} variant="workspace" />
      </div>
    </div>
  );
}

/** OverallDashboardPage skeleton: header + 5 KPIs + 2-column progress panels + activity filters/rows. */
export function OverallDashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading overall dashboard" style={{ display: 'grid', gap: 20, maxWidth: 1320 }}>
      <PageHeaderSkeleton actions={2} />
      <KpiStripSkeleton count={5} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: 18, alignItems: 'start' }}>
        <ProgressPanelSkeleton rows={4} />
        <ProgressPanelSkeleton rows={4} />
      </div>
      <div className="panel" style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Skeleton width={180} height={20} borderRadius={6} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Skeleton width={180} height={36} borderRadius={10} />
            <Skeleton width={96} height={36} borderRadius={999} />
            <Skeleton width={96} height={36} borderRadius={999} />
            <Skeleton width={120} height={36} borderRadius={10} />
          </div>
        </div>
        <TasksListSkeleton count={5} variant="workspace" />
      </div>
    </div>
  );
}

/** AllTasksPage content skeleton. The page renders its own header/KPI strip/
 *  section switcher above this, so only the sections below are skeletonized:
 *  Organizations, Projects, Boards (progress) grids, then task filters + rows. */
export function AllTasksSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading all tasks" style={{ display: 'grid', gap: 24 }}>
      {(['org', 'project', 'board'] as const).map((section) => (
        <div key={section} style={{ display: 'grid', gap: 12 }}>
          <Skeleton width={160} height={20} borderRadius={6} />
          <CardGridSkeleton
            count={6}
            variant={section === 'board' ? 'board' : 'compact'}
            label="Loading items"
          />
        </div>
      ))}
      <div style={{ display: 'grid', gap: 12 }}>
        <Skeleton width={150} height={20} borderRadius={6} />
        <div aria-hidden="true" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Skeleton width={220} height={38} borderRadius={10} />
          <Skeleton width={140} height={38} borderRadius={10} />
          <Skeleton width={130} height={38} borderRadius={10} />
        </div>
        <TasksListSkeleton count={5} variant="workspace" />
      </div>
    </div>
  );
}

/** TasksPage full-page skeleton: back button, header panel, summary cards,
 *  filter bar, then task rows. */
export function TasksPageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading board tasks" style={{ display: 'grid', gap: 18, maxWidth: 1200 }}>
      <Skeleton width={180} height={38} borderRadius={10} />
      <div className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Skeleton width={200} height={38} borderRadius={10} />
          <Skeleton width={150} height={38} borderRadius={999} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Skeleton width={88} height={38} borderRadius={10} />
          <Skeleton width={104} height={38} borderRadius={10} />
        </div>
      </div>
      <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="panel" style={{ display: 'grid', gap: 8, padding: 16 }}>
            <Skeleton width={84} height={12} borderRadius={6} muted />
            <Skeleton width={52} height={26} borderRadius={7} />
          </div>
        ))}
      </div>
      <div
        aria-hidden="true"
        style={{
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexWrap: 'wrap',
          background: '#FAF9F6',
          border: '1px solid #E7E5E0',
          borderRadius: 12,
          padding: 10,
        }}
      >
        <Skeleton width={220} height={38} borderRadius={10} />
        <Skeleton width={140} height={38} borderRadius={10} />
        <Skeleton width={130} height={38} borderRadius={10} />
        <Skeleton width={120} height={38} borderRadius={10} />
      </div>
      <TasksListSkeleton count={5} />
    </div>
  );
}

/** Notifications settings panels skeleton: preferences matrix rows
 *  (label + 2 toggle columns) followed by the DND panel fields. */
export function NotificationsSettingsSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading notification preferences" style={{ display: 'grid', gap: 20 }}>
      <div className="panel" style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'grid', gap: 7 }}>
          <Skeleton width={210} height={18} borderRadius={6} />
          <Skeleton width={330} height={13} borderRadius={6} />
        </div>
        <div aria-hidden="true" style={{ display: 'grid', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 8px' }}>
            <Skeleton width={140} height={12} borderRadius={5} muted />
            <Skeleton width={52} height={12} borderRadius={5} muted style={{ marginLeft: 'auto' }} />
            <Skeleton width={52} height={12} borderRadius={5} muted />
          </div>
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 8px',
                borderTop: '1px solid #F3F2EE',
              }}
            >
              <div style={{ display: 'grid', gap: 5, flex: 1 }}>
                <Skeleton width={idx % 2 === 0 ? '42%' : '34%'} height={14} borderRadius={6} />
                <Skeleton width="58%" height={11} borderRadius={5} muted />
              </div>
              <Skeleton width={40} height={22} borderRadius={999} />
              <Skeleton width={40} height={22} borderRadius={999} />
            </div>
          ))}
        </div>
      </div>
      <div className="panel" style={{ display: 'grid', gap: 14 }}>
        <Skeleton width={190} height={18} borderRadius={6} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
          <FormFieldSkeleton />
          <FormFieldSkeleton />
        </div>
        <div aria-hidden="true" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {Array.from({ length: 7 }).map((_, idx) => (
            <Skeleton key={idx} width={44} height={32} borderRadius={999} />
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Skeleton width={104} height={38} borderRadius={10} />
        </div>
      </div>
    </div>
  );
}

/** Organization notification settings skeleton: flag checkboxes + lead-hours
 *  input, then the defaults/enforcement table rows and a Save button. */
export function OrgNotificationSettingsSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading organization notification settings" style={{ display: 'grid', gap: 16 }}>
      <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Skeleton width={16} height={16} borderRadius={4} />
            <Skeleton width="62%" height={14} borderRadius={6} />
          </div>
        ))}
      </div>
      <div aria-hidden="true" style={{ maxWidth: 220 }}>
        <FormFieldSkeleton />
      </div>
      <div className="panel" style={{ display: 'grid', gap: 2, padding: 12 }}>
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '11px 8px',
              borderTop: idx === 0 ? undefined : '1px solid #F3F2EE',
            }}
          >
            <div style={{ flex: 1 }}>
              <Skeleton width={idx % 2 === 0 ? '46%' : '38%'} height={14} borderRadius={6} />
            </div>
            <Skeleton width={40} height={22} borderRadius={999} />
            <Skeleton width={40} height={22} borderRadius={999} />
            <Skeleton width={40} height={22} borderRadius={999} />
            <Skeleton width={40} height={22} borderRadius={999} />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Skeleton width={104} height={38} borderRadius={10} />
      </div>
    </div>
  );
}

/** Chat message bubbles (alternating sides, avatar on others' messages)
 *  matching ProjectChatSection's scroll box. */
export function ChatMessagesSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading messages" style={{ display: 'grid', gap: 12 }}>
      {Array.from({ length: count }).map((_, idx) => {
        const own = idx % 2 === 1;
        return (
          <div
            key={idx}
            aria-hidden="true"
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 10,
              justifyContent: own ? 'flex-end' : 'flex-start',
            }}
          >
            {!own && <Skeleton width={32} height={32} borderRadius="50%" />}
            <div
              style={{
                width: own ? '42%' : '54%',
                maxWidth: 420,
                background: own ? '#EEF2FF' : '#FFFFFF',
                border: '1px solid #E7E5E0',
                borderRadius: 14,
                padding: '12px 14px',
                display: 'grid',
                gap: 8,
              }}
            >
              {!own && <Skeleton width={84} height={11} borderRadius={5} muted />}
              <Skeleton width="92%" height={13} borderRadius={6} />
              <Skeleton width={own ? '58%' : '70%'} height={13} borderRadius={6} />
              <Skeleton width={56} height={10} borderRadius={5} muted style={{ justifySelf: own ? 'end' : 'start' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Project file rows (icon tile + name/meta + action buttons) matching
 *  ProjectFilesSection rows. */
export function ProjectFilesSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading project files" style={{ display: 'grid', gap: 10 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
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
            <Skeleton width={38} height={38} borderRadius={10} />
            <div style={{ display: 'grid', gap: 6, flex: 1, maxWidth: 340 }}>
              <Skeleton width="58%" height={14} borderRadius={6} />
              <Skeleton width="40%" height={12} borderRadius={6} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Skeleton width={64} height={32} borderRadius={8} />
            <Skeleton width={64} height={32} borderRadius={8} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Unscheduled-tasks section skeleton for WorkspaceCalendarPage
 *  (heading + pill, workspace-shaped task rows). */
export function UnscheduledTasksSkeleton({ count = 3 }: { count?: number }) {
  return (
    <section
      role="status"
      aria-busy="true"
      aria-label="Loading unscheduled tasks"
      style={{
        background: '#fff',
        border: '1px solid #E7E5DF',
        borderRadius: 14,
        padding: 18,
        display: 'grid',
        gap: 10,
      }}
    >
      <div aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Skeleton width={150} height={18} borderRadius={6} />
        <Skeleton width={36} height={22} borderRadius={999} />
      </div>
      <TasksListSkeleton count={count} variant="workspace" />
    </section>
  );
}
