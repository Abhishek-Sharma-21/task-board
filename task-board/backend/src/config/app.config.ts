import { createHash } from 'node:crypto';
import dotenv from 'dotenv';
import { assertSafeTestDatabaseUrl } from './test-db-guard.js';

const nodeEnv = process.env.NODE_ENV ?? 'development';

if (nodeEnv === 'test') {
  // Never auto-load .env (dev/prod DATABASE_URL) during test execution.
  dotenv.config({ path: '.env.test', override: false });
} else {
  dotenv.config();
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  dbSynchronize: boolean;
  jwtAccessSecret: string;
  jwtAccessExpiresIn: string;
  jwtRefreshExpiresIn: string;
  adminJwtAccessSecret: string;
  adminJwtAccessExpiresIn: string;
  adminJwtRefreshExpiresIn: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}

function resolveDatabaseUrl(): string {
  if (nodeEnv === 'test') {
    return assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  }
  return required('DATABASE_URL');
}

function resolveAdminJwtSecret(baseJwtSecret: string): string {
  const configured = process.env.ADMIN_JWT_ACCESS_SECRET;
  if (configured) {
    return configured;
  }
  if (nodeEnv === 'production') {
    throw new Error('ADMIN_JWT_ACCESS_SECRET is not configured');
  }
  return createHash('sha256')
    .update(`${baseJwtSecret}:taskboard-admin-jwt`)
    .digest('hex');
}

const jwtAccessSecret = required('JWT_ACCESS_SECRET');

export const appConfig: AppConfig = {
  nodeEnv,
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: resolveDatabaseUrl(),
  dbSynchronize: process.env.DB_SYNCHRONIZE === 'true',
  jwtAccessSecret,
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
  adminJwtAccessSecret: resolveAdminJwtSecret(jwtAccessSecret),
  adminJwtAccessExpiresIn: process.env.ADMIN_JWT_ACCESS_EXPIRES_IN ?? '15m',
  adminJwtRefreshExpiresIn: process.env.ADMIN_JWT_REFRESH_EXPIRES_IN ?? '7d',
};
