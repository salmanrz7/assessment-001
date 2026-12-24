const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'postgres']);

export const DEV_DATABASE_NAME = 'service_requests';
export const TEST_DATABASE_NAME = 'service_requests_test';

const ALLOWED_DATABASES = new Set([DEV_DATABASE_NAME, TEST_DATABASE_NAME]);

export type DatabaseTarget = {
  host: string;
  database: string;
};

export function parseDatabaseUrl(databaseUrl: string): DatabaseTarget {
  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL is not a valid URL');
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (!database) {
    throw new Error('DATABASE_URL must include a database name');
  }

  return {
    host: parsed.hostname,
    database,
  };
}

export function assertSafeDatabaseName(database: string): void {
  if (!/^[a-z0-9_]+$/.test(database)) {
    throw new Error(`Refusing to use unsafe database name "${database}"`);
  }
}

/**
 * Destructive seed/test resets may only run against the local assessment
 * databases. Production, remote hosts, and unknown database names are rejected.
 */
export function assertSafeForDestructiveReset(
  databaseUrl = process.env.DATABASE_URL,
  options: { requireTestDatabase?: boolean } = {},
): DatabaseTarget {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Refusing to reset database because NODE_ENV is production',
    );
  }

  const target = parseDatabaseUrl(databaseUrl);
  assertSafeDatabaseName(target.database);

  if (!LOCAL_HOSTS.has(target.host)) {
    throw new Error(
      `Refusing to reset database on non-local host "${target.host}"`,
    );
  }

  if (!ALLOWED_DATABASES.has(target.database)) {
    throw new Error(
      `Refusing to reset database "${target.database}". Allowed names: ${[
        ...ALLOWED_DATABASES,
      ].join(', ')}`,
    );
  }

  if (options.requireTestDatabase && target.database !== TEST_DATABASE_NAME) {
    throw new Error(
      `Tests may only reset "${TEST_DATABASE_NAME}", not "${target.database}"`,
    );
  }

  if (
    process.env.NODE_ENV === 'test' &&
    target.database !== TEST_DATABASE_NAME
  ) {
    throw new Error(
      `NODE_ENV=test may only reset "${TEST_DATABASE_NAME}", not "${target.database}"`,
    );
  }

  return target;
}
