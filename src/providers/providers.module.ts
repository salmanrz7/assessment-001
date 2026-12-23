import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProviderProfile } from '../entities/provider-profile.entity';
import { ProvidersController } from './providers.controller';
import { ProvidersService } from './providers.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProviderProfile])],
  controllers: [ProvidersController],
  providers: [ProvidersService],
})
export class ProvidersModule {}
