import * as dotenv from 'dotenv';

dotenv.config({ quiet: true });
import * as bcrypt from 'bcrypt';
import { AppDataSource } from './data-source';
import { assertSafeForDestructiveReset } from './assert-safe-database';
import { SEED_PASSWORD, SEED_USERS } from './seed-data';
import { UserRole } from '../common/enums';

export async function seedDatabase(): Promise<void> {
  assertSafeForDestructiveReset(process.env.DATABASE_URL, {
    requireTestDatabase: process.env.NODE_ENV === 'test',
  });

  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

  await AppDataSource.transaction(async (manager) => {
    await manager.query(`DELETE FROM service_requests`);
    await manager.query(`DELETE FROM provider_profiles`);
    await manager.query(`DELETE FROM users`);

    for (const user of SEED_USERS) {
      await manager.query(
        `
          INSERT INTO users (id, email, password_hash, name, role)
          VALUES ($1, $2, $3, $4, $5)
        `,
        [user.id, user.email, passwordHash, user.name, user.role],
      );

      if (user.role === UserRole.SERVICE_PROVIDER) {
        await manager.query(
          `
            INSERT INTO provider_profiles (user_id, availability)
            VALUES ($1, $2)
          `,
          [user.id, user.availability],
        );
      }
    }
  });
}

async function run(): Promise<void> {
  assertSafeForDestructiveReset(process.env.DATABASE_URL);
  await AppDataSource.initialize();
  try {
    await seedDatabase();
    // eslint-disable-next-line no-console
    console.log(`Seeded ${SEED_USERS.length} test users`);
  } finally {
    await AppDataSource.destroy();
  }
}

if (require.main === module) {
  run().catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exit(1);
  });
}
