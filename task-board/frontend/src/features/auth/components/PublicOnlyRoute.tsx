import { Navigate } from 'react-router-dom';
import { AuthCardSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../store/auth.store';

export function PublicOnlyRoute({ children }: { children: JSX.Element }) {
  const { accessToken, initialized } = useAuthStore();
  if (!initialized) {
    return <AuthCardSkeleton />;
  }
  if (accessToken) return <Navigate to="/invitations" replace />;
  return children;
}
