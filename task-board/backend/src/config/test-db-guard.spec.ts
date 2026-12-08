import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertSafeTestDatabaseUrl } from './test-db-guard.js';

describe('assertSafeTestDatabaseUrl', () => {
  it('rejects missing TEST_DATABASE_URL instead of falling back to DATABASE_URL', () => {
    expect(() =>
      assertSafeTestDatabaseUrl(
        undefined,
        'postgresql://user:pass@ep-dev.neon.tech/neondb',
      ),
    ).toThrow(/TEST_DATABASE_URL is required/);
  });

  it('rejects TEST_DATABASE_URL matching dev DATABASE_URL even with tampered query params', () => {
    const devUrl = 'postgresql://user:pass@ep-dev.neon.tech/neondb?sslmode=require';
    const tampered =
      'postgresql://user:pass@ep-dev.neon.tech/neondb?sslmode=require&channel_binding=requiresd';
    expect(() => assertSafeTestDatabaseUrl(tampered, devUrl)).toThrow(
      /resolves to the exact same host, port, and database/,
    );

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-guard-'));
    const envPath = path.join(tmpDir, '.env');
    fs.writeFileSync(envPath, `DATABASE_URL="${devUrl}"\n`, 'utf8');
    expect(() => assertSafeTestDatabaseUrl(tampered, undefined, envPath)).toThrow(
      /resolves to the exact same host, port, and database/,
    );
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects database names without "test" on the same/unknown host and URLs containing "prod"', () => {
    expect(() =>
      assertSafeTestDatabaseUrl(
        'postgresql://user:pass@ep-branch.neon.tech/neondb',
        '',
        '/nonexistent/.env',
      ),
    ).toThrow(/must explicitly contain "test"/);

    expect(() =>
      assertSafeTestDatabaseUrl('postgresql://user:pass@ep-prod.neon.tech/taskboard_test'),
    ).toThrow(/production-like database URL/);
  });

  it('accepts an isolated Neon test database/branch distinct from DATABASE_URL', () => {
    const devUrl = 'postgresql://user:pass@ep-dev.neon.tech/neondb?sslmode=require';
    const testBranchUrl =
      'postgresql://user:pass@ep-test-branch.neon.tech/neondb?sslmode=require';
    expect(assertSafeTestDatabaseUrl(testBranchUrl, devUrl)).toBe(testBranchUrl);
  });
});
