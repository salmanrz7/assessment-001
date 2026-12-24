import { Client } from 'pg';
import * as dotenv from 'dotenv';
import {
  assertSafeDatabaseName,
  assertSafeForDestructiveReset,
  TEST_DATABASE_NAME,
} from '../src/database/assert-safe-database';

dotenv.config({ quiet: true });

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://assessment:assessment@localhost:5433/service_requests_test';

function adminUrl(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  url.pathname = '/postgres';
  return url.toString();
}

export default async function globalSetup(): Promise<void> {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET =
    process.env.JWT_SECRET ?? 'test-jwt-secret-value-32chars';
  process.env.TEST_DATABASE_URL = TEST_DATABASE_URL;
  process.env.DATABASE_URL = TEST_DATABASE_URL;

  const target = assertSafeForDestructiveReset(TEST_DATABASE_URL, {
    requireTestDatabase: true,
  });
  assertSafeDatabaseName(target.database);

  if (target.database !== TEST_DATABASE_NAME) {
    throw new Error(`Tests must use ${TEST_DATABASE_NAME}`);
  }

  const admin = new Client({ connectionString: adminUrl(TEST_DATABASE_URL) });
  await admin.connect();
  try {
    const existing = await admin.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [target.database],
    );
    if (existing.rowCount === 0) {
      await admin.query(`CREATE DATABASE ${target.database}`);
    }
  } finally {
    await admin.end();
  }

  const { AppDataSource } = await import('../src/database/data-source');
  await AppDataSource.initialize();
  try {
    await AppDataSource.runMigrations();
    const { seedDatabase } = await import('../src/database/seed');
    await seedDatabase();
  } finally {
    await AppDataSource.destroy();
  }
}
