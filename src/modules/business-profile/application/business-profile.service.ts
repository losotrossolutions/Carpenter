import { Injectable } from '@nestjs/common';
import { BusinessProfile } from '@prisma/client';
import {
  BusinessProfileRepository,
  UpdateBusinessProfileData,
} from '../domain/business-profile.repository';

@Injectable()
export class BusinessProfileService {
  constructor(private readonly repository: BusinessProfileRepository) {}

  get(): Promise<BusinessProfile> {
    return this.repository.getOrCreateDefault();
  }

  async update(data: UpdateBusinessProfileData): Promise<BusinessProfile> {
    await this.repository.getOrCreateDefault();
    return this.repository.update(data);
  }
}
