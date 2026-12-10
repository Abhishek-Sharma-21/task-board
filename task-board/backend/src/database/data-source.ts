import 'reflect-metadata';
import dotenv from 'dotenv';
import { DataSource } from 'typeorm';
import { assertSafeTestDatabaseUrl } from '../config/test-db-guard.js';

const nodeEnv = process.env.NODE_ENV ?? 'development';
if (nodeEnv === 'test') {
  dotenv.config({ path: '.env.test', override: false });
} else {
  dotenv.config();
}

const url =
  nodeEnv === 'test'
    ? assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL)
    : process.env.DATABASE_URL;

if (!url) {
  throw new Error('DATABASE_URL is required to initialize TypeORM DataSource');
}

export const AppDataSource = new DataSource({
  type: 'postgres',
  url,
  entities: ['dist/**/*.entity.js'],
  migrations: ['dist/database/migrations/*.js'],
  synchronize: false,
});
