import { Module } from '@nestjs/common';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { ProjectModule } from './modules/project/project.module';
import { RoomModule } from './modules/room/room.module';
import { ModuleItemModule } from './modules/module-item/module-item.module';
import { MaterialModule } from './modules/material/material.module';
import { EdgeBandingModule } from './modules/edge-banding/edge-banding.module';
import { HardwareModule } from './modules/hardware/hardware.module';
import { QuoteModule } from './modules/quote/quote.module';
import { FurnitureModule } from './modules/furniture/furniture.module';
import { BusinessProfileModule } from './modules/business-profile/business-profile.module';
import { ClientQuoteModule } from './modules/client-quote/client-quote.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { SupplierModule } from './modules/supplier/supplier.module';
import { OffcutModule } from './modules/offcut/offcut.module';
import { StockConsumptionModule } from './modules/stock-consumption/stock-consumption.module';
import { ProductionOrderModule } from './modules/production-order/production-order.module';

@Module({
  imports: [
    PrismaModule,
    ProjectModule,
    RoomModule,
    ModuleItemModule,
    MaterialModule,
    EdgeBandingModule,
    HardwareModule,
    QuoteModule,
    FurnitureModule,
    BusinessProfileModule,
    ClientQuoteModule,
    CatalogModule,
    SupplierModule,
    OffcutModule,
    StockConsumptionModule,
    ProductionOrderModule,
  ],
})
export class AppModule {}
