import { Module } from '@nestjs/common';
import { ProductionOrderService } from './application/production-order.service';
import { ProductionOrderRepository } from './domain/production-order.repository';
import { PrismaProductionOrderRepository } from './infrastructure/prisma-production-order.repository';
import { ProductionOrderController } from './presentation/production-order.controller';

@Module({
  controllers: [ProductionOrderController],
  providers: [
    ProductionOrderService,
    {
      provide: ProductionOrderRepository,
      useClass: PrismaProductionOrderRepository,
    },
  ],
})
export class ProductionOrderModule {}
