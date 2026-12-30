import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { registerTokenProvider } from '../api/client';
import { authApi } from '../api/endpoints';
import type { AuthUser } from '../types/models';

const TOKEN_KEY = 'taskboard_mobile_access_token';
const USER_KEY = 'taskboard_mobile_user';
const REFRESH_KEY = 'taskboard_mobile_refresh_token';

/** In-memory mirror of the stored rotating refresh token (SecureStore reads
 *  are async; the 15-minute access token needs refreshes from many parallel
 *  requests, which must share ONE deduped rotation — a second presentation
 *  of the pre-rotation token would be rejected). */
let refreshTokenCache: string | null = null;
let refreshInflight: Promise<string | null> | null = null;

async function persistRefreshToken(token: string | null): Promise<void> {
  refreshTokenCache = token;
  if (token) {
    await storageSet(REFRESH_KEY, token);
  } else {
    await storageRemove(REFRESH_KEY);
  }
}

async function storageGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function storageSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function storageRemove(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

interface AuthState {
  hydrated: boolean;
  hasSeenSplash: boolean;
  accessToken: string | null;
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  pendingVerificationEmail: string | null;

  hydrate: () => Promise<void>;
  dismissSplash: () => void;
  signIn: (email: string, password: string) => Promise<'signed_in' | 'verify_email' | 'error'>;
  signUp: (name: string, email: string, password: string) => Promise<boolean>;
  verifyOtp: (email: string, otp: string) => Promise<boolean>;
  resendOtp: (email: string) => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<string | null>;
  verifyResetOtp: (
    email: string,
    otp: string,
  ) => Promise<{ resetToken: string; expiresAt: string } | null>;
  resetPassword: (resetToken: string, newPassword: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  clearError: () => void;
  clearPendingVerification: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  hydrated: false,
  hasSeenSplash: false,
  accessToken: null,
  user: null,
  loading: false,
  error: null,
  pendingVerificationEmail: null,
  hydrate: async () => {
    try {
      const [token, userJson, storedRefresh] = await Promise.all([
        storageGet(TOKEN_KEY),
        storageGet(USER_KEY),
        storageGet(REFRESH_KEY),
      ]);
      refreshTokenCache = storedRefresh;
      const parsedUser = userJson ? (JSON.parse(userJson) as AuthUser) : null;

      if (token && parsedUser) {
        set({
          accessToken: token,
          user: parsedUser,
          hasSeenSplash: true,
          hydrated: true,
        });
        // Cached user is fresh enough; skip redundant /auth/me round-trip.
        return;
      }
    } catch {
      // fall through
    }
    set({ hydrated: true });
  },

  dismissSplash: () => set({ hasSeenSplash: true }),

  clearError: () => set({ error: null }),

  clearPendingVerification: () => set({ pendingVerificationEmail: null }),

  signIn: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const res = await authApi.login(email.trim(), password);
      if ('requiresEmailVerification' in res) {
        set({
          loading: false,
          pendingVerificationEmail: res.email,
          error: res.message,
        });
        return 'verify_email';
      }
      // Fast path: update UI immediately, persist tokens in background.
      set({
        accessToken: res.accessToken,
        user: res.user,
        hasSeenSplash: true,
        pendingVerificationEmail: null,
        loading: false,
      });
      // Background persist (SecureStore is slow on Android; don't block UI).
      void (async () => {
        await Promise.all([
          storageSet(TOKEN_KEY, res.accessToken),
          storageSet(USER_KEY, JSON.stringify(res.user)),
          res.refreshToken ? persistRefreshToken(res.refreshToken) : Promise.resolve(),
        ]);
      })();
      return 'signed_in';
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Sign in failed',
      });
      return 'error';
    }
  },

  signUp: async (name, email, password) => {
    set({ loading: true, error: null });
    try {
      const res = await authApi.register(name.trim(), email.trim(), password);
      set({
        loading: false,
        pendingVerificationEmail: res.email || email.trim(),
      });
      return true;
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Account creation failed',
      });
      return false;
    }
  },

  verifyOtp: async (email, otp) => {
    set({ loading: true, error: null });
    try {
      await authApi.verifyEmail(email.trim(), otp.trim());
      set({ loading: false, pendingVerificationEmail: null });
      return true;
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Invalid or expired OTP',
      });
      return false;
    }
  },

  resendOtp: async (email) => {
    set({ loading: true, error: null });
    try {
      await authApi.resendVerification(email.trim());
      set({ loading: false });
      return true;
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Could not resend code',
      });
      return false;
    }
  },

  requestPasswordReset: async (email) => {
    set({ loading: true, error: null });
    try {
      const res = await authApi.requestPasswordReset(email.trim().toLowerCase());
      set({ loading: false });
      return res.message;
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Could not send reset code',
      });
      return null;
    }
  },

  verifyResetOtp: async (email, otp) => {
    set({ loading: true, error: null });
    try {
      const res = await authApi.verifyResetOtp(email.trim().toLowerCase(), otp.trim());
      set({ loading: false });
      return { resetToken: res.resetToken, expiresAt: res.expiresAt };
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Invalid or expired OTP',
      });
      return null;
    }
  },

  resetPassword: async (resetToken, newPassword) => {
    set({ loading: true, error: null });
    try {
      await authApi.resetPassword(resetToken, newPassword);
      set({ loading: false });
      return true;
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Could not reset password',
      });
      return false;
    }
  },

  signOut: async () => {
    // 1) Immediately clear local session so UI/navigation sees logged-out state
    //    before the network request finishes.
    const currentRefresh = refreshTokenCache ?? (await storageGet(REFRESH_KEY));
    await Promise.all([
      storageRemove(TOKEN_KEY),
      storageRemove(USER_KEY),
      persistRefreshToken(null),
    ]);
    set({
      accessToken: null,
      user: null,
      error: null,
      pendingVerificationEmail: null,
    });

    // 2) Fire logout API in background (best-effort, no blocking).
    if (currentRefresh) {
      authApi.logout(currentRefresh).catch(() => {});
    }
  },
}));

registerTokenProvider({
  getAccessToken: () => useAuthStore.getState().accessToken,
  refreshSession: async () => {
    // Dedupe concurrent 401s: the backend rotates on every refresh, so
    // parallel rotations would invalidate each other's refresh tokens.
    if (refreshInflight) return refreshInflight;
    refreshInflight = (async () => {
      try {
        const currentRefresh =
          refreshTokenCache ?? (await storageGet(REFRESH_KEY));
        refreshTokenCache = currentRefresh;
        const res = await authApi.refresh(currentRefresh ?? undefined);
        await storageSet(TOKEN_KEY, res.accessToken);
        if (res.refreshToken) {
          await persistRefreshToken(res.refreshToken);
        }
        useAuthStore.setState({ accessToken: res.accessToken });
        return res.accessToken;
      } catch {
        return null;
      } finally {
        refreshInflight = null;
      }
    })();
    return refreshInflight;
  },
  onAuthFailure: async () => {
    await Promise.all([
      storageRemove(TOKEN_KEY),
      storageRemove(USER_KEY),
      persistRefreshToken(null),
    ]);
    useAuthStore.setState({ accessToken: null, user: null });
  },
});
