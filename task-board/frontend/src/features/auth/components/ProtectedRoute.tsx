import { Navigate } from 'react-router-dom';
import { AppShellSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../store/auth.store';
import { AuthSplashScreen } from './AuthSplashScreen';

export function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { accessToken, initialized, workspacePreparing, user } = useAuthStore();
  if (!initialized) {
    return <AppShellSkeleton />;
  }
  if (!accessToken) return <Navigate to="/login" replace />;
  if (workspacePreparing) {
    return <AuthSplashScreen mode="workspace" userName={user?.name} />;
  }
  return children;
}
