import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AvailabilityStatus } from '../common/enums';
import { ProviderProfile } from '../entities/provider-profile.entity';

@Injectable()
export class ProvidersService {
  constructor(
    @InjectRepository(ProviderProfile)
    private readonly profilesRepository: Repository<ProviderProfile>,
  ) {}

  async updateAvailability(providerId: string, availability: AvailabilityStatus) {
    const profile = await this.profilesRepository.findOne({
      where: { userId: providerId },
    });

    if (!profile) {
      throw new NotFoundException('Provider profile was not found');
    }

    profile.availability = availability;
    const saved = await this.profilesRepository.save(profile);

    return {
      providerId: saved.userId,
      availability: saved.availability,
      updatedAt: saved.updatedAt,
    };
  }
}
