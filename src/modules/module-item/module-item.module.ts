import { Module } from '@nestjs/common';
import { QuoteModule } from '../quote/quote.module';
import { ModuleItemService } from './application/module-item.service';
import { ModuleItemRepository } from './domain/module-item.repository';
import { PrismaModuleItemRepository } from './infrastructure/prisma-module-item.repository';
import { ModuleItemController } from './presentation/module-item.controller';

@Module({
  imports: [QuoteModule],
  controllers: [ModuleItemController],
  providers: [
    ModuleItemService,
    {
      provide: ModuleItemRepository,
      useClass: PrismaModuleItemRepository,
    },
  ],
  exports: [ModuleItemService],
})
export class ModuleItemModule {}
