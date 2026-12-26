import { Module } from '@nestjs/common';
import { FurnitureModule } from '../furniture/furniture.module';
import { SupplierModule } from '../supplier/supplier.module';
import { HardwareService } from './application/hardware.service';
import { HardwareRepository } from './domain/hardware.repository';
import { PrismaHardwareRepository } from './infrastructure/prisma-hardware.repository';
import { HardwareController } from './presentation/hardware.controller';

@Module({
  imports: [FurnitureModule, SupplierModule],
  controllers: [HardwareController],
  providers: [
    HardwareService,
    {
      provide: HardwareRepository,
      useClass: PrismaHardwareRepository,
    },
  ],
  exports: [HardwareService],
})
export class HardwareModule {}
