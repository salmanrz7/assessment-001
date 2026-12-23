import * as dotenv from 'dotenv';

dotenv.config({ quiet: true });
import { DataSource } from 'typeorm';
import { User } from '../entities/user.entity';
import { ProviderProfile } from '../entities/provider-profile.entity';
import { ServiceRequest } from '../entities/service-request.entity';
import { InitSchema1734960000000 } from './migrations/1734960000000-InitSchema';

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [User, ProviderProfile, ServiceRequest],
  migrations: [InitSchema1734960000000],
  synchronize: false,
  logging: false,
});
