import { Module } from '@nestjs/common';
import { BusinessProfileModule } from '../business-profile/business-profile.module';
import { FurnitureService } from './application/furniture.service';
import { FurnitureRepository } from './domain/furniture.repository';
import { PrismaFurnitureRepository } from './infrastructure/prisma-furniture.repository';
import { FurnitureController } from './presentation/furniture.controller';

@Module({
  imports: [BusinessProfileModule],
  controllers: [FurnitureController],
  providers: [
    FurnitureService,
    {
      provide: FurnitureRepository,
      useClass: PrismaFurnitureRepository,
    },
  ],
  exports: [FurnitureService, FurnitureRepository],
})
export class FurnitureModule {}
