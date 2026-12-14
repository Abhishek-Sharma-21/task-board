import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { DashboardSkeleton } from '../components/ui/Skeleton';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute';
import { PublicOnlyRoute } from '../features/auth/components/PublicOnlyRoute';

const LandingPage = lazy(() =>
  import('../features/landing/pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const LoginPage = lazy(() =>
  import('../features/auth/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const VerifyEmailPage = lazy(() =>
  import('../features/auth/pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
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

function withSuspense(element: ReactNode) {
  return <Suspense fallback={<DashboardSkeleton />}>{element}</Suspense>;
}

export const router = createBrowserRouter([
  { path: '/', element: withSuspense(<LandingPage />) },
  {
    path: '/login',
    element: (
      <PublicOnlyRoute>
        {withSuspense(<LoginPage />)}
      </PublicOnlyRoute>
    ),
  },
  {
    path: '/verify-email',
    element: (
      <PublicOnlyRoute>
        {withSuspense(<VerifyEmailPage />)}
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
      { path: '/organizations/:organizationId/projects/:projectId/board', element: withSuspense(<BoardPage />) },
      { path: '/organizations/:organizationId/projects/:projectId/tasks', element: withSuspense(<TasksPage />) },
      { path: '/dashboard', element: withSuspense(<OverallDashboardPage />) },
      { path: '/board', element: withSuspense(<AllTasksPage />) },
      { path: '/projects', element: withSuspense(<WorkspaceProjectsPage scope="organization" />) },
      { path: '/tasks', element: withSuspense(<WorkspaceTasksViewPage scope="organization" />) },
      { path: '/calendar', element: withSuspense(<WorkspaceCalendarPage scope="organization" />) },
      { path: '/my-space', element: withSuspense(<MySpacePage />) },
      { path: '/personal/projects', element: withSuspense(<WorkspaceProjectsPage scope="personal" />) },
      { path: '/personal/projects/:projectId', element: withSuspense(<ProjectDetailsPage />) },
      { path: '/personal/projects/:projectId/board', element: withSuspense(<BoardPage />) },
      { path: '/personal/projects/:projectId/tasks', element: withSuspense(<TasksPage />) },
      { path: '/personal/tasks', element: withSuspense(<WorkspaceTasksViewPage scope="personal" />) },
      { path: '/personal/calendar', element: withSuspense(<WorkspaceCalendarPage scope="personal" />) },
      { path: '/shared-with-me', element: withSuspense(<SharedWithMePage />) },
      { path: '/organizations/:id', element: withSuspense(<OrganizationDetailsPage />) },
      { path: '/organizations/:organizationId/projects/:projectId', element: withSuspense(<ProjectDetailsPage />) },
      { path: '/invitations', element: withSuspense(<ReceivedInvitationsPage />) },
      { path: '/settings', element: withSuspense(<CentralSettingsPage />) },
      { path: '/settings/notifications', element: withSuspense(<NotificationsSettingsPage />) },
      { path: '/settings/personal', element: withSuspense(<PersonalSettingsPage />) },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
