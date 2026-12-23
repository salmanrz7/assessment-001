import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProviderProfile } from '../entities/provider-profile.entity';
import { ServiceRequest } from '../entities/service-request.entity';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';

@Module({
  imports: [TypeOrmModule.forFeature([ServiceRequest, ProviderProfile])],
  controllers: [RequestsController],
  providers: [RequestsService],
})
export class RequestsModule {}
