import { Module } from '@nestjs/common';
import { FurnitureModule } from '../furniture/furniture.module';
import { HardwareService } from './application/hardware.service';
import { HardwareRepository } from './domain/hardware.repository';
import { PrismaHardwareRepository } from './infrastructure/prisma-hardware.repository';
import { HardwareController } from './presentation/hardware.controller';

@Module({
  imports: [FurnitureModule],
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
