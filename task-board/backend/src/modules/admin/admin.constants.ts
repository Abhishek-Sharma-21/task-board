import { appConfig } from '../../config/app.config.js';
import type { AdminRole } from './entities/admin.entity.js';

export const ADMIN_JWT_SERVICE = Symbol('ADMIN_JWT_SERVICE');

export const ADMIN_REFRESH_COOKIE_NAME = 'task-board_admin_refreshToken';

export interface AdminJwtPayload {
  sub: string;
  email: string;
  role: AdminRole;
  type: 'admin';
}

export function getAdminRefreshCookieOptions(
  production = appConfig.nodeEnv === 'production',
) {
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? ('none' as const) : ('lax' as const),
    path: '/api/admin/auth',
    maxAge: parseDurationMs(appConfig.adminJwtRefreshExpiresIn, 7 * 24 * 60 * 60 * 1000),
  };
}

export function parseDurationMs(raw: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/.exec(raw.trim());
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = match[2];
  return unit === 's'
    ? amount * 1000
    : unit === 'm'
      ? amount * 60_000
      : unit === 'h'
        ? amount * 3_600_000
        : amount * 86_400_000;
}

export function getAdminRefreshTokenExpiry(): Date {
  return new Date(
    Date.now() +
      parseDurationMs(appConfig.adminJwtRefreshExpiresIn, 7 * 24 * 60 * 60 * 1000),
  );
}
