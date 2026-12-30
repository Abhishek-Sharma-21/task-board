import { apiClient } from '../../../lib/api-client';
import type { AuthResponse, MessageResponse, VerifyResetOtpResponse } from '../types/auth.types';

export const authApi = {
  register: (input: { name: string; email: string; password: string }) =>
    apiClient.post<AuthResponse>('/auth/register', input),
  login: (input: { email: string; password: string }) => apiClient.post<AuthResponse>('/auth/login', input),
  verifyEmail: (input: { email: string; otp: string }) => apiClient.post<AuthResponse>('/auth/verify-email', input),
  resendVerification: (input: { email: string }) => apiClient.post<AuthResponse>('/auth/resend-verification', input),
  requestPasswordReset: (input: { email: string }) =>
    apiClient.post<MessageResponse>('/auth/forgot-password', input),
  verifyResetOtp: (input: { email: string; otp: string }) =>
    apiClient.post<VerifyResetOtpResponse>('/auth/verify-reset-otp', input),
  resetPassword: (input: { resetToken: string; newPassword: string }) =>
    apiClient.post<MessageResponse>('/auth/reset-password', input),
  refresh: () => apiClient.post<AuthResponse>('/auth/refresh'),
  me: (token: string) => apiClient.get<AuthResponse>('/auth/me', { headers: { Authorization: `Bearer ${token}` } }),
  logout: () => apiClient.post<AuthResponse>('/auth/logout'),
};
