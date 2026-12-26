import { Module } from '@nestjs/common';
import { SupplierService } from './application/supplier.service';
import { SupplierRepository } from './domain/supplier.repository';
import { PrismaSupplierRepository } from './infrastructure/prisma-supplier.repository';
import { SupplierController } from './presentation/supplier.controller';

@Module({
  controllers: [SupplierController],
  providers: [
    SupplierService,
    {
      provide: SupplierRepository,
      useClass: PrismaSupplierRepository,
    },
  ],
  exports: [SupplierService, SupplierRepository],
})
export class SupplierModule {}
