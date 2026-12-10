import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { VerifyEmailPage } from '../features/auth/pages/VerifyEmailPage';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute';
import { PublicOnlyRoute } from '../features/auth/components/PublicOnlyRoute';
import { BoardPage } from '../features/boards/pages/BoardPage';
import { TasksPage } from '../features/tasks/pages/TasksPage';
import { AllTasksPage } from '../features/tasks/pages/AllTasksPage';
import { LandingPage } from '../features/landing/pages/LandingPage';
import { OrganizationDetailsPage } from '../features/organizations/pages/OrganizationDetailsPage';
import { ReceivedInvitationsPage } from '../features/organizations/pages/ReceivedInvitationsPage';
import { NotificationsSettingsPage } from '../features/notifications/pages/NotificationsSettingsPage';
import { PersonalSettingsPage } from '../features/organizations/pages/PersonalSettingsPage';
import { CentralSettingsPage } from '../features/settings/pages/CentralSettingsPage';
import { ProjectDetailsPage } from '../features/projects/pages/ProjectDetailsPage';
import { SharedWithMePage } from '../features/projects/pages/SharedWithMePage';
import { WorkspaceProjectsPage } from '../features/projects/pages/WorkspaceProjectsPage';
import { MySpacePage } from '../features/tasks/pages/MySpacePage';
import { OverallDashboardPage } from '../features/tasks/pages/OverallDashboardPage';
import { WorkspaceCalendarPage } from '../features/tasks/pages/WorkspaceCalendarPage';
import { WorkspaceTasksViewPage } from '../features/tasks/pages/WorkspaceTasksViewPage';

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  {
    path: '/login',
    element: (
      <PublicOnlyRoute>
        <LoginPage />
      </PublicOnlyRoute>
    ),
  },
  {
    path: '/verify-email',
    element: (
      <PublicOnlyRoute>
        <VerifyEmailPage />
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
      { path: '/organizations/:organizationId/projects/:projectId/board', element: <BoardPage /> },
      { path: '/organizations/:organizationId/projects/:projectId/tasks', element: <TasksPage /> },
      { path: '/dashboard', element: <OverallDashboardPage /> },
      { path: '/board', element: <AllTasksPage /> },
      { path: '/projects', element: <WorkspaceProjectsPage scope="organization" /> },
      { path: '/tasks', element: <WorkspaceTasksViewPage scope="organization" /> },
      { path: '/calendar', element: <WorkspaceCalendarPage scope="organization" /> },
      { path: '/my-space', element: <MySpacePage /> },
      { path: '/personal/projects', element: <WorkspaceProjectsPage scope="personal" /> },
      { path: '/personal/tasks', element: <WorkspaceTasksViewPage scope="personal" /> },
      { path: '/personal/calendar', element: <WorkspaceCalendarPage scope="personal" /> },
      { path: '/shared-with-me', element: <SharedWithMePage /> },
      { path: '/organizations/:id', element: <OrganizationDetailsPage /> },
      { path: '/organizations/:organizationId/projects/:projectId', element: <ProjectDetailsPage /> },
      { path: '/invitations', element: <ReceivedInvitationsPage /> },
      { path: '/settings', element: <CentralSettingsPage /> },
      { path: '/settings/notifications', element: <NotificationsSettingsPage /> },
      { path: '/settings/personal', element: <PersonalSettingsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
