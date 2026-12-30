import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { authApi } from '../api/auth.api';
import type { AuthUser } from '../types/auth.types';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  accessTokenExpiresAt: number | null;
  loading: boolean;
  workspacePreparing: boolean;
  error: string | null;
  initialized: boolean;
  pendingVerificationEmail: string | null;
  setWorkspacePreparing: (preparing: boolean) => void;
  register: (input: { name: string; email: string; password: string }) => Promise<{ requiresEmailVerification: boolean; email: string }>;
  login: (input: { email: string; password: string }) => Promise<{ requiresEmailVerification: boolean }>;
  verifyEmail: (input: { email: string; otp: string }) => Promise<void>;
  resendVerification: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<string>;
  verifyResetOtp: (input: { email: string; otp: string }) => Promise<{ resetToken: string; expiresAt: string }>;
  resetPassword: (input: { resetToken: string; newPassword: string }) => Promise<string>;
  refresh: () => Promise<void>;
  fetchMe: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
  startRefreshTimer: () => void;
  clearRefreshTimer: () => void;
}

const REFRESH_BUFFER_MS = 30_000;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

function decodeJwtExp(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const decoded = JSON.parse(atob(padded)) as { exp?: number };
    return typeof decoded.exp === 'number' ? decoded.exp * 1000 : null;
  } catch {
    return null;
  }
}

function clearSession(set: (state: Partial<AuthState>) => void) {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  set({ user: null, accessToken: null, accessTokenExpiresAt: null });
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      accessTokenExpiresAt: null,
      loading: false,
      workspacePreparing: false,
      error: null,
      initialized: false,
      pendingVerificationEmail: null,

      setWorkspacePreparing: (preparing) => set({ workspacePreparing: preparing }),
      clearError: () => set({ error: null }),

      clearRefreshTimer: () => {
        if (refreshTimer) {
          clearTimeout(refreshTimer);
          refreshTimer = null;
        }
      },

      startRefreshTimer: () => {
        if (refreshTimer) {
          clearTimeout(refreshTimer);
          refreshTimer = null;
        }
        const exp = get().accessTokenExpiresAt;
        if (!exp) return;
        const delay = Math.max(exp - Date.now() - REFRESH_BUFFER_MS, 0);
        refreshTimer = setTimeout(() => {
          void get().refresh();
        }, delay);
      },

      register: async (input) => {
        set({ loading: true, error: null });
        try {
          const res = await authApi.register(input);
          const requiresEmailVerification = res.requiresEmailVerification ?? true;
          set({
            loading: false,
            pendingVerificationEmail: requiresEmailVerification ? input.email : null,
          });
          return { requiresEmailVerification, email: input.email };
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : 'Register failed' });
          throw err;
        }
      },

      login: async (input) => {
        set({ loading: true, error: null });
        try {
          const data = await authApi.login(input);

          if (data.requiresEmailVerification) {
            set({
              loading: false,
              error: null,
              pendingVerificationEmail: input.email,
            });
            return { requiresEmailVerification: true };
          }

          const accessToken = data.accessToken ?? null;
          set({
            loading: false,
            user: data.user ?? null,
            accessToken,
            accessTokenExpiresAt: accessToken ? decodeJwtExp(accessToken) : null,
            pendingVerificationEmail: null,
          });
          get().startRefreshTimer();
          return { requiresEmailVerification: false };
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : 'Login failed' });
          throw err;
        }
      },

      verifyEmail: async (input) => {
        set({ loading: true, error: null });
        try {
          await authApi.verifyEmail(input);
          set({ loading: false, pendingVerificationEmail: null });
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : 'Verification failed' });
          throw err;
        }
      },

      resendVerification: async (email) => {
        set({ loading: true, error: null });
        try {
          await authApi.resendVerification({ email });
          set({ loading: false, pendingVerificationEmail: email });
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : 'Failed to resend OTP' });
          throw err;
        }
      },

      requestPasswordReset: async (email) => {
        set({ loading: true, error: null });
        try {
          const data = await authApi.requestPasswordReset({ email });
          set({ loading: false });
          return data.message;
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : 'Failed to send reset OTP' });
          throw err;
        }
      },

      verifyResetOtp: async (input) => {
        set({ loading: true, error: null });
        try {
          const data = await authApi.verifyResetOtp(input);
          set({ loading: false });
          return { resetToken: data.resetToken, expiresAt: data.expiresAt };
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : 'Invalid or expired OTP' });
          throw err;
        }
      },

      resetPassword: async (input) => {
        set({ loading: true, error: null });
        try {
          const data = await authApi.resetPassword(input);
          set({ loading: false });
          return data.message;
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : 'Failed to reset password' });
          throw err;
        }
      },

      refresh: async () => {
        try {
          const data = await authApi.refresh();
          const accessToken = data.accessToken;

          if (!accessToken) {
            throw new Error('Access token not received');
          }

          set({
            accessToken,
            accessTokenExpiresAt: decodeJwtExp(accessToken),
            initialized: true,
          });

          get().startRefreshTimer();
        } catch {
          clearSession(set);
          set({ initialized: true });
        }
      },

      fetchMe: async () => {
        const token = get().accessToken;
        const exp = get().accessTokenExpiresAt;

        try {
          let activeToken = token;

          // Token missing or expired: try refresh using HTTP-only cookie
          if (!activeToken || !exp || exp <= Date.now()) {
            const refreshed = await authApi.refresh();

            activeToken = refreshed.accessToken ?? null;

            if (!activeToken) {
              throw new Error('Access token not received');
            }

            set({
              accessToken: activeToken,
              accessTokenExpiresAt: decodeJwtExp(activeToken),
            });
          }

          // Verify current/new access token
          const data = await authApi.me(activeToken);

          set({
            user: data.user ?? get().user,
            initialized: true,
          });

          get().startRefreshTimer();
        } catch {
          // If existing access token fails, try refreshing once
          try {
            const refreshed = await authApi.refresh();
            const newToken = refreshed.accessToken;

            if (!newToken) {
              throw new Error('Access token not received');
            }

            set({
              accessToken: newToken,
              accessTokenExpiresAt: decodeJwtExp(newToken),
            });

            const data = await authApi.me(newToken);

            set({
              user: data.user ?? get().user,
              initialized: true,
            });

            get().startRefreshTimer();
          } catch {
            clearSession(set);
            set({ initialized: true });
          }
        }
      },

      logout: async () => {
        set({ loading: true, error: null });
        try {
          await authApi.logout();
        } finally {
          clearSession(set);
          set({ loading: false, workspacePreparing: false, error: null, initialized: true });
        }
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        accessToken: state.accessToken,
        accessTokenExpiresAt: state.accessTokenExpiresAt,
        user: state.user,
        pendingVerificationEmail: state.pendingVerificationEmail,
      }),
    },
  ),
);
