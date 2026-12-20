import { Module } from '@nestjs/common';
import { FurnitureService } from './application/furniture.service';
import { FurnitureRepository } from './domain/furniture.repository';
import { PrismaFurnitureRepository } from './infrastructure/prisma-furniture.repository';
import { FurnitureController } from './presentation/furniture.controller';

@Module({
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
