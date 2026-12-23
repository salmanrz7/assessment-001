import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { AuthUser } from '../common/decorators/current-user.decorator';
import {
  AvailabilityStatus,
  RequestStatus,
  UserRole,
} from '../common/enums';
import { ProviderProfile } from '../entities/provider-profile.entity';
import { ServiceRequest } from '../entities/service-request.entity';
import { CreateRequestDto } from './dto/create-request.dto';
import {
  mapServiceRequest,
  mapServiceRequestEntity,
  returningRows,
  ServiceRequestResponse,
  ServiceRequestRow,
} from './request.mapper';

@Injectable()
export class RequestsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ServiceRequest)
    private readonly requestsRepository: Repository<ServiceRequest>,
    @InjectRepository(ProviderProfile)
    private readonly profilesRepository: Repository<ProviderProfile>,
  ) {}

  async create(customerId: string, dto: CreateRequestDto): Promise<ServiceRequestResponse> {
    const created = this.requestsRepository.create({
      customerId,
      pickupLat: dto.pickupLat,
      pickupLng: dto.pickupLng,
      destinationLat: dto.destinationLat,
      destinationLng: dto.destinationLng,
      assignedProviderId: null,
      status: RequestStatus.PENDING,
    });

    const saved = await this.requestsRepository.save(created);
    return mapServiceRequestEntity(saved);
  }

  async listForUser(user: AuthUser): Promise<ServiceRequestResponse[]> {
    if (user.role === UserRole.CUSTOMER) {
      const requests = await this.requestsRepository.find({
        where: { customerId: user.id },
        order: { createdAt: 'DESC' },
      });
      return requests.map(mapServiceRequestEntity);
    }

    const profile = await this.profilesRepository.findOne({
      where: { userId: user.id },
    });
    if (!profile) {
      throw new ForbiddenException('Provider profile was not found');
    }

    const query = this.requestsRepository
      .createQueryBuilder('request')
      .where('request.assignedProviderId = :providerId', { providerId: user.id });

    if (profile.availability === AvailabilityStatus.AVAILABLE) {
      query.orWhere('request.status = :pending', { pending: RequestStatus.PENDING });
    }

    const requests = await query.orderBy('request.createdAt', 'DESC').getMany();
    return requests.map(mapServiceRequestEntity);
  }

  async accept(requestId: string, providerId: string): Promise<ServiceRequestResponse> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const profiles = await manager.query(
          `
            SELECT user_id, availability
            FROM provider_profiles
            WHERE user_id = $1
            FOR UPDATE
          `,
          [providerId],
        );

        if (!profiles[0]) {
          throw new ForbiddenException('Provider profile was not found');
        }
        if (profiles[0].availability !== AvailabilityStatus.AVAILABLE) {
          throw new ConflictException('Only available providers can accept requests');
        }

        const requests = (await manager.query(
          `
            SELECT *
            FROM service_requests
            WHERE id = $1
            FOR UPDATE
          `,
          [requestId],
        )) as ServiceRequestRow[];

        const current = requests[0];
        if (!current) {
          throw new NotFoundException('Service request was not found');
        }

        if (
          current.status === RequestStatus.ACCEPTED &&
          current.assigned_provider_id === providerId
        ) {
          return mapServiceRequest(current);
        }

        if (current.status !== RequestStatus.PENDING) {
          throw new ConflictException('Only pending requests can be accepted');
        }

        const activeAssignments = await manager.query(
          `
            SELECT id
            FROM service_requests
            WHERE assigned_provider_id = $1
              AND status = 'ACCEPTED'
            FOR UPDATE
          `,
          [providerId],
        );

        if (activeAssignments.length > 0) {
          throw new ConflictException('Provider already has an active request');
        }

        const updated = returningRows<ServiceRequestRow>(
          await manager.query(
            `
            UPDATE service_requests
            SET status = 'ACCEPTED',
                assigned_provider_id = $1,
                updated_at = now()
            WHERE id = $2
              AND status = 'PENDING'
              AND assigned_provider_id IS NULL
            RETURNING *
          `,
            [providerId, requestId],
          ),
        );

        if (!updated[0]) {
          throw new ConflictException('Request was already accepted by another provider');
        }

        return mapServiceRequest(updated[0]);
      });
    } catch (error) {
      this.rethrowAssignmentConflict(error);
    }
  }

  async complete(requestId: string, providerId: string): Promise<ServiceRequestResponse> {
    return this.dataSource.transaction(async (manager) => {
      const requests = (await manager.query(
        `
          SELECT *
          FROM service_requests
          WHERE id = $1
          FOR UPDATE
        `,
        [requestId],
      )) as ServiceRequestRow[];

      const current = requests[0];
      if (!current || current.assigned_provider_id !== providerId) {
        throw new NotFoundException('Service request was not found');
      }

      if (current.status !== RequestStatus.ACCEPTED) {
        throw new ConflictException('Only accepted requests can be completed');
      }

      const updated = returningRows<ServiceRequestRow>(
        await manager.query(
          `
          UPDATE service_requests
          SET status = 'COMPLETED',
              updated_at = now()
          WHERE id = $1
            AND assigned_provider_id = $2
            AND status = 'ACCEPTED'
          RETURNING *
        `,
          [requestId, providerId],
        ),
      );

      if (!updated[0]) {
        throw new ConflictException('Only accepted requests can be completed');
      }

      return mapServiceRequest(updated[0]);
    });
  }

  async cancel(requestId: string, customerId: string): Promise<ServiceRequestResponse> {
    return this.dataSource.transaction(async (manager) => {
      const requests = (await manager.query(
        `
          SELECT *
          FROM service_requests
          WHERE id = $1
          FOR UPDATE
        `,
        [requestId],
      )) as ServiceRequestRow[];

      const current = requests[0];
      if (!current || current.customer_id !== customerId) {
        throw new NotFoundException('Service request was not found');
      }

      if (current.status !== RequestStatus.PENDING) {
        throw new ConflictException('Only pending requests can be cancelled');
      }

      const updated = returningRows<ServiceRequestRow>(
        await manager.query(
          `
          UPDATE service_requests
          SET status = 'CANCELLED',
              updated_at = now()
          WHERE id = $1
            AND customer_id = $2
            AND status = 'PENDING'
          RETURNING *
        `,
          [requestId, customerId],
        ),
      );

      if (!updated[0]) {
        throw new ConflictException('Only pending requests can be cancelled');
      }

      return mapServiceRequest(updated[0]);
    });
  }

  private rethrowAssignmentConflict(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as { code?: string; constraint?: string };
      if (
        driverError?.code === '23505' &&
        driverError.constraint === 'service_requests_one_active_assignment_per_provider'
      ) {
        throw new ConflictException('Provider already has an active request');
      }
      if (driverError?.code === '23505' || driverError?.code === '23514') {
        throw new ConflictException(
          'The request could not be assigned because of a conflicting update',
        );
      }
    }

    throw error;
  }
}
