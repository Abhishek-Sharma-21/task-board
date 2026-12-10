import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { useAuthStore } from '../store/auth.store';
import { LoginPage } from './LoginPage';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('LoginPage splash transition', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      accessToken: null,
      accessTokenExpiresAt: null,
      loading: false,
      workspacePreparing: false,
      error: null,
      initialized: true,
      pendingVerificationEmail: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows the sign-in splash screen immediately on submit and navigates after login', async () => {
    const loginPending = deferred<{ requiresEmailVerification: boolean }>();
    const loginSpy = vi.fn().mockImplementation(() => loginPending.promise);
    const fetchOrgsSpy = vi.fn().mockResolvedValue(undefined);

    useAuthStore.setState({ login: loginSpy });
    useOrganizationStore.setState({ fetchOrganizations: fetchOrgsSpy });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/invitations" element={<div>Invitations Destination</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText('At least 8 characters'), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Sign in' })[1]);

    expect(await screen.findByRole('status', { name: 'Welcome back' })).toBeTruthy();
    expect(screen.getByText('Verifying your credentials…')).toBeTruthy();
    expect(screen.queryByPlaceholderText('you@example.com')).toBeNull();

    loginPending.resolve({ requiresEmailVerification: false });

    await waitFor(() => {
      expect(screen.getByText('Invitations Destination')).toBeTruthy();
    });
    expect(fetchOrgsSpy).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().workspacePreparing).toBe(false);
  });

  it('returns to the login form with preserved inputs and error message if sign-in fails', async () => {
    const loginPending = deferred<{ requiresEmailVerification: boolean }>();
    const loginSpy = vi.fn().mockImplementation(async () => {
      try {
        return await loginPending.promise;
      } catch (err) {
        useAuthStore.setState({ error: err instanceof Error ? err.message : 'Login failed' });
        throw err;
      }
    });

    useAuthStore.setState({ login: loginSpy });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText('At least 8 characters'), {
      target: { value: 'WrongPass1!' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Sign in' })[1]);

    expect(await screen.findByRole('status', { name: 'Welcome back' })).toBeTruthy();

    loginPending.reject(new Error('Invalid email or password'));

    expect(await screen.findByText('Invalid email or password')).toBeTruthy();
    expect((screen.getByPlaceholderText('you@example.com') as HTMLInputElement).value).toBe('alice@example.com');
    expect((screen.getByPlaceholderText('At least 8 characters') as HTMLInputElement).value).toBe('WrongPass1!');
  });

  it('shows the sign-up splash screen on submit before redirecting to email verification', async () => {
    const registerPending = deferred<{ requiresEmailVerification: boolean; email: string }>();
    const registerSpy = vi.fn().mockImplementation(() => registerPending.promise);
    useAuthStore.setState({ register: registerSpy });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/verify-email" element={<div>Verify Email Destination</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    fireEvent.change(screen.getByPlaceholderText('Your name'), { target: { value: 'Alice QA' } });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'alice.signup@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText('At least 8 characters'), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('status', { name: 'Setting up your account' })).toBeTruthy();
    expect(screen.getByText('Creating your TaskSpace account…')).toBeTruthy();

    registerPending.resolve({ requiresEmailVerification: true, email: 'alice.signup@example.com' });

    await waitFor(() => {
      expect(screen.getByText('Verify Email Destination')).toBeTruthy();
    });
  });

  it('keeps showing the workspace splash inside ProtectedRoute while workspacePreparing is true', () => {
    useAuthStore.setState({
      initialized: true,
      accessToken: 'jwt-token',
      workspacePreparing: true,
      user: {
        id: 'u1',
        name: 'Alice QA',
        email: 'alice@example.com',
        platformRole: 'USER',
        isEmailVerified: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    });

    render(
      <MemoryRouter>
        <ProtectedRoute>
          <div>Workspace Content</div>
        </ProtectedRoute>
      </MemoryRouter>,
    );

    expect(screen.getByRole('status', { name: 'Welcome back, Alice QA' })).toBeTruthy();
    expect(screen.queryByText('Workspace Content')).toBeNull();
  });
});
