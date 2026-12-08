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
import { ProjectDetailsPage } from '../features/projects/pages/ProjectDetailsPage';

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
      { path: '/board', element: <AllTasksPage /> },
      { path: '/organizations/:id', element: <OrganizationDetailsPage /> },
      { path: '/organizations/:organizationId/projects/:projectId', element: <ProjectDetailsPage /> },
      { path: '/invitations', element: <ReceivedInvitationsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
