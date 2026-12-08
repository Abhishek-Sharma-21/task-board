import fs from 'node:fs';
import path from 'node:path';

/** Read DATABASE_URL directly from backend/.env (without mutating process.env) for comparison. */
export function readDevEnvDatabaseUrl(
  envFilePath = path.resolve(process.cwd(), '.env'),
): string | undefined {
  if (!fs.existsSync(envFilePath)) {
    return undefined;
  }
  const content = fs.readFileSync(envFilePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^DATABASE_URL\s*=\s*(.+)$/.exec(line);
    if (!match) continue;
    return match[1].trim().replace(/^['"]|['"]$/g, '');
  }
  return undefined;
}

/**
 * Validate that TEST_DATABASE_URL points strictly to an isolated test PostgreSQL database
 * (either a distinct Neon test project/branch endpoint or a database whose name contains "test")
 * and never matches the development or production DATABASE_URL.
 */
export function assertSafeTestDatabaseUrl(
  rawTestUrl: string | undefined,
  envDatabaseUrl = process.env.DATABASE_URL,
  devEnvFilePath?: string,
): string {
  const testUrl = rawTestUrl?.trim();
  if (!testUrl) {
    throw new Error(
      'TEST_DATABASE_URL is required when NODE_ENV=test. Refusing to fall back to DATABASE_URL.',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(testUrl);
  } catch {
    throw new Error(`TEST_DATABASE_URL is not a valid URL: "${testUrl}"`);
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(
      `TEST_DATABASE_URL must use postgres/postgresql protocol (received "${parsed.protocol}").`,
    );
  }

  const lowerUrl = testUrl.toLowerCase();
  if (lowerUrl.includes('prod')) {
    throw new Error(
      `Refusing to run tests against production-like database URL ("${parsed.hostname}").`,
    );
  }

  const normalizedHost = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const dbName = parsed.pathname.replace(/^\/+/, '').toLowerCase();
  if (!dbName) {
    throw new Error('TEST_DATABASE_URL must specify a database name.');
  }

  const devUrls = [envDatabaseUrl, readDevEnvDatabaseUrl(devEnvFilePath)].filter(
    (u): u is string => Boolean(u && u.trim()),
  );

  let isolatedFromDistinctDevHost = false;
  for (const devUrl of devUrls) {
    if (testUrl === devUrl.trim()) {
      throw new Error(
        'Refusing to run tests: TEST_DATABASE_URL matches development/production DATABASE_URL.',
      );
    }
    try {
      const parsedDev = new URL(devUrl);
      const devHost = parsedDev.hostname.replace(/^\[|\]$/g, '').toLowerCase();
      const devPort = parsedDev.port || '5432';
      const testPort = parsed.port || '5432';
      const devDb = parsedDev.pathname.replace(/^\/+/, '').toLowerCase();

      if (devHost === normalizedHost && devPort === testPort && devDb === dbName) {
        throw new Error(
          'Refusing to run tests: TEST_DATABASE_URL resolves to the exact same host, port, and database as DATABASE_URL.',
        );
      }

      if (devHost !== normalizedHost) {
        isolatedFromDistinctDevHost = true;
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Refusing to run tests')) {
        throw err;
      }
    }
  }

  // Require "test" in the DB name unless proven isolated on a separate non-dev/non-prod host endpoint (e.g. a dedicated Neon test branch whose default DB is /neondb).
  if (!dbName.includes('test') && !isolatedFromDistinctDevHost) {
    throw new Error(
      `TEST_DATABASE_URL database name must explicitly contain "test" (received "${dbName}") to prevent touching dev/prod databases.`,
    );
  }

  return testUrl;
}
