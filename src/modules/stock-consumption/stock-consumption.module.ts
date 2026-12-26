import { Module } from '@nestjs/common';
import { FurnitureModule } from '../furniture/furniture.module';
import { StockConsumptionService } from './application/stock-consumption.service';
import { StockConsumptionRepository } from './domain/stock-consumption.repository';
import { PrismaStockConsumptionRepository } from './infrastructure/prisma-stock-consumption.repository';
import { StockConsumptionController } from './presentation/stock-consumption.controller';

@Module({
  imports: [FurnitureModule],
  controllers: [StockConsumptionController],
  providers: [
    StockConsumptionService,
    {
      provide: StockConsumptionRepository,
      useClass: PrismaStockConsumptionRepository,
    },
  ],
})
export class StockConsumptionModule {}
