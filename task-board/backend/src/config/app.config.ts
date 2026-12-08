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

export const appConfig: AppConfig = {
  nodeEnv,
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: resolveDatabaseUrl(),
  dbSynchronize: process.env.DB_SYNCHRONIZE === 'true',
  jwtAccessSecret: required('JWT_ACCESS_SECRET'),
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
};
