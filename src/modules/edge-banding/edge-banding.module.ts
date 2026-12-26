import { Module } from '@nestjs/common';
import { FurnitureModule } from '../furniture/furniture.module';
import { SupplierModule } from '../supplier/supplier.module';
import { EdgeBandingService } from './application/edge-banding.service';
import { EdgeBandingRepository } from './domain/edge-banding.repository';
import { PrismaEdgeBandingRepository } from './infrastructure/prisma-edge-banding.repository';
import { EdgeBandingController } from './presentation/edge-banding.controller';

@Module({
  imports: [FurnitureModule, SupplierModule],
  controllers: [EdgeBandingController],
  providers: [
    EdgeBandingService,
    {
      provide: EdgeBandingRepository,
      useClass: PrismaEdgeBandingRepository,
    },
  ],
  exports: [EdgeBandingService],
})
export class EdgeBandingModule {}
