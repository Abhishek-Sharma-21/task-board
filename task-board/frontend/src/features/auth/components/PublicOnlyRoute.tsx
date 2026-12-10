import { Navigate } from 'react-router-dom';
import { AppShellSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../store/auth.store';

export function PublicOnlyRoute({ children }: { children: JSX.Element }) {
  const { accessToken, initialized } = useAuthStore();
  if (!initialized) {
    return <AppShellSkeleton />;
  }
  if (accessToken) return <Navigate to="/invitations" replace />;
  return children;
}
