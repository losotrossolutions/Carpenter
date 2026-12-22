import { Module } from '@nestjs/common';
import { BusinessProfileService } from './application/business-profile.service';
import { BusinessProfileRepository } from './domain/business-profile.repository';
import { PrismaBusinessProfileRepository } from './infrastructure/prisma-business-profile.repository';
import { BusinessProfileController } from './presentation/business-profile.controller';

@Module({
  controllers: [BusinessProfileController],
  providers: [
    BusinessProfileService,
    {
      provide: BusinessProfileRepository,
      useClass: PrismaBusinessProfileRepository,
    },
  ],
  exports: [BusinessProfileService],
})
export class BusinessProfileModule {}
