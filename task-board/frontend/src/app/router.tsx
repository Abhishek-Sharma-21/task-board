import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, useRouteError } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import {
  AllTasksSkeleton,
  AuthCardSkeleton,
  CalendarSkeleton,
  InvitationsListSkeleton,
  KanbanBoardSkeleton,
  LandingSkeleton,
  MySpaceSkeleton,
  NotificationsSettingsSkeleton,
  OrganizationDetailsSkeleton,
  OverallDashboardSkeleton,
  PageHeaderSkeleton,
  PageSkeleton,
  ProjectDetailsSkeleton,
  ProjectsPageSkeleton,
  SettingsPageSkeleton,
  TasksPageSkeleton,
  WorkspaceTasksSkeleton,
} from '../components/ui/Skeleton';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute';
import { PublicOnlyRoute } from '../features/auth/components/PublicOnlyRoute';

const ContactPage = lazy(() =>
  import('../features/landing/pages/ContactPage').then((m) => ({ default: m.ContactPage })),
);

const LandingPage = lazy(() =>
  import('../features/landing/pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const LoginPage = lazy(() =>
  import('../features/auth/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const VerifyEmailPage = lazy(() =>
  import('../features/auth/pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('../features/auth/pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const BoardPage = lazy(() =>
  import('../features/boards/pages/BoardPage').then((m) => ({ default: m.BoardPage })),
);
const TasksPage = lazy(() =>
  import('../features/tasks/pages/TasksPage').then((m) => ({ default: m.TasksPage })),
);
const AllTasksPage = lazy(() =>
  import('../features/tasks/pages/AllTasksPage').then((m) => ({ default: m.AllTasksPage })),
);
const OverallDashboardPage = lazy(() =>
  import('../features/tasks/pages/OverallDashboardPage').then((m) => ({
    default: m.OverallDashboardPage,
  })),
);
const MySpacePage = lazy(() =>
  import('../features/tasks/pages/MySpacePage').then((m) => ({ default: m.MySpacePage })),
);
const WorkspaceCalendarPage = lazy(() =>
  import('../features/tasks/pages/WorkspaceCalendarPage').then((m) => ({
    default: m.WorkspaceCalendarPage,
  })),
);
const WorkspaceTasksViewPage = lazy(() =>
  import('../features/tasks/pages/WorkspaceTasksViewPage').then((m) => ({
    default: m.WorkspaceTasksViewPage,
  })),
);
const WorkspaceProjectsPage = lazy(() =>
  import('../features/projects/pages/WorkspaceProjectsPage').then((m) => ({
    default: m.WorkspaceProjectsPage,
  })),
);
const ProjectDetailsPage = lazy(() =>
  import('../features/projects/pages/ProjectDetailsPage').then((m) => ({
    default: m.ProjectDetailsPage,
  })),
);
const SharedWithMePage = lazy(() =>
  import('../features/projects/pages/SharedWithMePage').then((m) => ({
    default: m.SharedWithMePage,
  })),
);
const ProjectInvitationsPage = lazy(() =>
  import('../features/projects/pages/ProjectInvitationsPage').then((m) => ({
    default: m.ProjectInvitationsPage,
  })),
);
const OrganizationDetailsPage = lazy(() =>
  import('../features/organizations/pages/OrganizationDetailsPage').then((m) => ({
    default: m.OrganizationDetailsPage,
  })),
);
const ReceivedInvitationsPage = lazy(() =>
  import('../features/organizations/pages/ReceivedInvitationsPage').then((m) => ({
    default: m.ReceivedInvitationsPage,
  })),
);
const PersonalSettingsPage = lazy(() =>
  import('../features/organizations/pages/PersonalSettingsPage').then((m) => ({
    default: m.PersonalSettingsPage,
  })),
);
const CentralSettingsPage = lazy(() =>
  import('../features/settings/pages/CentralSettingsPage').then((m) => ({
    default: m.CentralSettingsPage,
  })),
);
const NotificationsSettingsPage = lazy(() =>
  import('../features/notifications/pages/NotificationsSettingsPage').then((m) => ({
    default: m.NotificationsSettingsPage,
  })),
);

const AiAssistantPage = lazy(() =>
  import('../features/ai/pages/AiAssistantPage').then((m) => ({
    default: m.AiAssistantPage,
  })),
);

function withSuspense(element: ReactNode, fallback: ReactNode = <PageSkeleton />) {
  return <Suspense fallback={fallback}>{element}</Suspense>;
}

/** Invitations lazy-load fallback: header + invitation rows. */
function InvitationsPageFallback() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading invitations" style={{ display: 'grid', gap: 20, maxWidth: 920 }}>
      <PageHeaderSkeleton actions={0} />
      <InvitationsListSkeleton count={3} />
    </div>
  );
}

/** Notifications settings lazy-load fallback: header + preferences/DND panels. */
function NotificationsSettingsPageFallback() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading notification settings" style={{ display: 'grid', gap: 20, maxWidth: 920 }}>
      <PageHeaderSkeleton actions={0} />
      <NotificationsSettingsSkeleton />
    </div>
  );
}

function AppRouteErrorBoundary() {
  const error = useRouteError();
  const isChunkLoadError =
    error instanceof Error &&
    (error.name === 'ChunkLoadError' ||
      /dynamically imported module|importing a module script failed|loading chunk .* failed/i.test(
        error.message,
      ));

  return (
    <main
      role="alert"
      style={{
        minHeight: '60vh',
        display: 'grid',
        placeContent: 'center',
        gap: 12,
        padding: 24,
        textAlign: 'center',
      }}
    >
      <h1 style={{ margin: 0, color: '#20243A' }}>
        {isChunkLoadError ? 'This page needs to be refreshed' : 'This page could not be loaded'}
      </h1>
      <p style={{ margin: 0, color: '#656B83' }}>
        {isChunkLoadError
          ? 'The app may have updated while it was open. Reload to get the latest version.'
          : 'Something went wrong while loading this page. Reload to try again.'}
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        style={{
          justifySelf: 'center',
          marginTop: 8,
          padding: '10px 18px',
          border: 0,
          borderRadius: 10,
          background: '#5146E5',
          color: '#FFFFFF',
          font: 'inherit',
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        Reload app
      </button>
    </main>
  );
}

const appRoutes = [
  {
    path: '/contact',
    element: withSuspense(<ContactPage />, <LandingSkeleton />),
  },
  { path: '/', element: withSuspense(<LandingPage />, <LandingSkeleton />) },
  {
    path: '/login',
    element: (
      <PublicOnlyRoute>
        {withSuspense(<LoginPage />, <AuthCardSkeleton />)}
      </PublicOnlyRoute>
    ),
  },
  {
    path: '/verify-email',
    element: (
      <PublicOnlyRoute>
        {withSuspense(<VerifyEmailPage />, <AuthCardSkeleton />)}
      </PublicOnlyRoute>
    ),
  },
  {
    path: '/forgot-password',
    element: (
      <PublicOnlyRoute>
        {withSuspense(<ForgotPasswordPage />, <AuthCardSkeleton />)}
      </PublicOnlyRoute>
    ),
  },
  {
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { path: '/organizations/:organizationId/projects/:projectId/board', element: withSuspense(<BoardPage />, <KanbanBoardSkeleton />) },
      { path: '/organizations/:organizationId/projects/:projectId/tasks', element: withSuspense(<TasksPage />, <TasksPageSkeleton />) },
      { path: '/dashboard', element: withSuspense(<OverallDashboardPage />, <OverallDashboardSkeleton />) },
      { path: '/ai', element: withSuspense(<AiAssistantPage />, <PageSkeleton />) },
      { path: '/ai/:threadId', element: withSuspense(<AiAssistantPage />, <PageSkeleton />) },
      { path: '/board', element: withSuspense(<AllTasksPage />, <AllTasksSkeleton />) },
      { path: '/projects', element: withSuspense(<WorkspaceProjectsPage scope="organization" />, <ProjectsPageSkeleton />) },
      { path: '/tasks', element: withSuspense(<WorkspaceTasksViewPage scope="organization" />, <WorkspaceTasksSkeleton />) },
      { path: '/calendar', element: withSuspense(<WorkspaceCalendarPage scope="organization" />, <CalendarSkeleton />) },
      { path: '/my-space', element: withSuspense(<MySpacePage />, <MySpaceSkeleton />) },
      { path: '/personal/projects', element: withSuspense(<WorkspaceProjectsPage scope="personal" />, <ProjectsPageSkeleton />) },
      { path: '/personal/projects/:projectId', element: withSuspense(<ProjectDetailsPage />, <ProjectDetailsSkeleton />) },
      { path: '/personal/projects/:projectId/board', element: withSuspense(<BoardPage />, <KanbanBoardSkeleton />) },
      { path: '/personal/projects/:projectId/tasks', element: withSuspense(<TasksPage />, <TasksPageSkeleton />) },
      { path: '/personal/tasks', element: withSuspense(<WorkspaceTasksViewPage scope="personal" />, <WorkspaceTasksSkeleton />) },
      { path: '/personal/calendar', element: withSuspense(<WorkspaceCalendarPage scope="personal" />, <CalendarSkeleton />) },
      { path: '/shared-with-me', element: withSuspense(<SharedWithMePage />, <ProjectsPageSkeleton variant="compact" />) },
      { path: '/project-invitations', element: withSuspense(<ProjectInvitationsPage />, <InvitationsPageFallback />) },
      { path: '/organizations/:id', element: withSuspense(<OrganizationDetailsPage />, <OrganizationDetailsSkeleton />) },
      { path: '/organizations/:organizationId/projects/:projectId', element: withSuspense(<ProjectDetailsPage />, <ProjectDetailsSkeleton />) },
      { path: '/invitations', element: withSuspense(<ReceivedInvitationsPage />, <InvitationsPageFallback />) },
      { path: '/settings', element: withSuspense(<CentralSettingsPage />, <SettingsPageSkeleton variant="central" />) },
      { path: '/settings/notifications', element: withSuspense(<NotificationsSettingsPage />, <NotificationsSettingsPageFallback />) },
      { path: '/settings/personal', element: withSuspense(<PersonalSettingsPage />, <SettingsPageSkeleton variant="personal" />) },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter([
  {
    errorElement: <AppRouteErrorBoundary />,
    children: appRoutes,
  },
]);
