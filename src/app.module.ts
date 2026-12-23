import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { loadEnv } from './config/env';
import { InitSchema1734960000000 } from './database/migrations/1734960000000-InitSchema';
import { ProviderProfile } from './entities/provider-profile.entity';
import { ServiceRequest } from './entities/service-request.entity';
import { User } from './entities/user.entity';
import { HealthController } from './health/health.controller';
import { ProvidersModule } from './providers/providers.module';
import { RequestsModule } from './requests/requests.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => {
        const env = loadEnv();
        return {
          type: 'postgres' as const,
          url: env.databaseUrl,
          entities: [User, ProviderProfile, ServiceRequest],
          migrations: [InitSchema1734960000000],
          synchronize: false,
        };
      },
    }),
    AuthModule,
    ProvidersModule,
    RequestsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
