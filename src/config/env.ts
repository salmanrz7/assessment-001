export type AppEnv = {
  port: number;
  nodeEnv: string;
  databaseUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
};

export function loadEnv(): AppEnv {
  const databaseUrl = process.env.DATABASE_URL;
  const jwtSecret = process.env.JWT_SECRET;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  if (!jwtSecret || jwtSecret.length < 16) {
    throw new Error('JWT_SECRET is required and must be at least 16 characters');
  }

  return {
    port: Number(process.env.PORT ?? 3000),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    databaseUrl,
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
  };
}
