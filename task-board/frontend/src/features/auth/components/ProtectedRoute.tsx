import { Navigate, useLocation } from 'react-router-dom';
import { AppShellSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../store/auth.store';
import { AuthSplashScreen } from './AuthSplashScreen';

export function ProtectedRoute({ children }: { children: JSX.Element }) {
  const location = useLocation();
  const { accessToken, initialized, workspacePreparing, user } = useAuthStore();
  if (!initialized) {
    return <AppShellSkeleton />;
  }
  if (!accessToken) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (workspacePreparing) {
    return <AuthSplashScreen mode="workspace" userName={user?.name} />;
  }
  return children;
}
