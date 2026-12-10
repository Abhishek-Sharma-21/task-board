import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { ToastContainer } from '../components/ui/ToastContainer';
import { useAuthStore } from '../features/auth/store/auth.store';
import { AppProviders } from './providers/AppProviders';
import { router } from './router';

export function App() {
  const fetchMe = useAuthStore((s) => s.fetchMe);
  useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  return (
    <AppProviders>
      <RouterProvider router={router} />
      <ToastContainer />
    </AppProviders>
  );
}
