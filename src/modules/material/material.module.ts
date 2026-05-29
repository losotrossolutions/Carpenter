import { Module } from '@nestjs/common';
import { MaterialService } from './application/material.service';
import { MaterialRepository } from './domain/material.repository';
import { PrismaMaterialRepository } from './infrastructure/prisma-material.repository';
import { MaterialController } from './presentation/material.controller';

@Module({
  controllers: [MaterialController],
  providers: [
    MaterialService,
    {
      provide: MaterialRepository,
      useClass: PrismaMaterialRepository,
    },
  ],
  exports: [MaterialService],
})
export class MaterialModule {}
