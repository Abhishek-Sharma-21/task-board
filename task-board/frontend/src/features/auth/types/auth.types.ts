export interface AuthUser {
  id: string;
  name: string;
  email: string;
  platformRole: 'SUPER_ADMIN' | 'USER';
  isEmailVerified?: boolean;
  createdAt?: string;
}

export interface AuthResponse {
  message?: string;
  status?: string;
  email?: string;
  user?: AuthUser;
  accessToken?: string;
  refreshTokenExpiresAt?: string;
  requiresEmailVerification?: boolean;
}

export interface MessageResponse {
  message: string;
}

export interface VerifyResetOtpResponse {
  message: string;
  resetToken: string;
  expiresAt: string;
}
