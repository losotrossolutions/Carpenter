import { Injectable } from '@nestjs/common';
import { BusinessProfile } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  BusinessProfileRepository,
  UpdateBusinessProfileData,
} from '../domain/business-profile.repository';

const PROFILE_ID = 'default';

@Injectable()
export class PrismaBusinessProfileRepository extends BusinessProfileRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  getOrCreateDefault(): Promise<BusinessProfile> {
    return this.prisma.businessProfile.upsert({
      where: { id: PROFILE_ID },
      update: {},
      create: { id: PROFILE_ID },
    });
  }

  update(data: UpdateBusinessProfileData): Promise<BusinessProfile> {
    return this.prisma.businessProfile.upsert({
      where: { id: PROFILE_ID },
      update: data,
      create: { id: PROFILE_ID, ...data },
    });
  }
}
