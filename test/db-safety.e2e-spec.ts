import { assertSafeForDestructiveReset } from '../src/database/assert-safe-database';

describe('Database reset safety', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('allows the local assessment test database', () => {
    process.env.NODE_ENV = 'test';
    expect(() =>
      assertSafeForDestructiveReset(
        'postgresql://assessment:assessment@localhost:5433/service_requests_test',
        { requireTestDatabase: true },
      ),
    ).not.toThrow();
  });

  it('refuses production mode even for a local database', () => {
    process.env.NODE_ENV = 'production';
    expect(() =>
      assertSafeForDestructiveReset(
        'postgresql://assessment:assessment@localhost:5433/service_requests',
      ),
    ).toThrow(/production/);
  });

  it('refuses a remote host', () => {
    process.env.NODE_ENV = 'development';
    expect(() =>
      assertSafeForDestructiveReset(
        'postgresql://assessment:assessment@db.example.com:5432/service_requests',
      ),
    ).toThrow(/non-local host/);
  });

  it('refuses an unknown database name', () => {
    process.env.NODE_ENV = 'development';
    expect(() =>
      assertSafeForDestructiveReset(
        'postgresql://assessment:assessment@localhost:5432/ezra_ai',
      ),
    ).toThrow(/Refusing to reset database/);
  });

  it('refuses to let tests reset the development database', () => {
    process.env.NODE_ENV = 'test';
    expect(() =>
      assertSafeForDestructiveReset(
        'postgresql://assessment:assessment@localhost:5433/service_requests',
        { requireTestDatabase: true },
      ),
    ).toThrow(/service_requests_test/);
  });
});
