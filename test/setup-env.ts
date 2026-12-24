// Tests must never inherit a development or production DATABASE_URL from .env.
process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT ?? '3001';
process.env.JWT_SECRET =
  process.env.JWT_SECRET ?? 'test-jwt-secret-value-32chars';
process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? '1h';
process.env.TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://assessment:assessment@localhost:5433/service_requests_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
