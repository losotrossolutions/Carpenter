import { Module } from '@nestjs/common';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { ProjectModule } from './modules/project/project.module';
import { RoomModule } from './modules/room/room.module';
import { ModuleItemModule } from './modules/module-item/module-item.module';
import { MaterialModule } from './modules/material/material.module';
import { EdgeBandingModule } from './modules/edge-banding/edge-banding.module';
import { QuoteModule } from './modules/quote/quote.module';
import { FurnitureModule } from './modules/furniture/furniture.module';

@Module({
  imports: [
    PrismaModule,
    ProjectModule,
    RoomModule,
    ModuleItemModule,
    MaterialModule,
    EdgeBandingModule,
    QuoteModule,
    FurnitureModule,
  ],
})
export class AppModule {}
