import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';

export function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { accessToken, initialized } = useAuthStore();
  if (!initialized) {
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F6F5F2' }}>Loading...</div>;
  }
  if (!accessToken) return <Navigate to="/login" replace />;
  return children;
}
