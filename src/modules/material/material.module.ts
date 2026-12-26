import { Module } from '@nestjs/common';
import { FurnitureModule } from '../furniture/furniture.module';
import { SupplierModule } from '../supplier/supplier.module';
import { MaterialService } from './application/material.service';
import { MaterialRepository } from './domain/material.repository';
import { PrismaMaterialRepository } from './infrastructure/prisma-material.repository';
import { MaterialController } from './presentation/material.controller';

@Module({
  imports: [FurnitureModule, SupplierModule],
  controllers: [MaterialController],
  providers: [
    MaterialService,
    {
      provide: MaterialRepository,
      useClass: PrismaMaterialRepository,
    },
  ],
  exports: [MaterialService, MaterialRepository],
})
export class MaterialModule {}
