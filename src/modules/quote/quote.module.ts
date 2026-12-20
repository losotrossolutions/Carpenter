import { Module } from '@nestjs/common';
import { FurnitureModule } from '../furniture/furniture.module';
import { QuoteService } from './application/quote.service';
import { QuoteRepository } from './domain/quote.repository';
import { PrismaQuoteRepository } from './infrastructure/prisma-quote.repository';
import { QuoteController } from './presentation/quote.controller';

@Module({
  imports: [FurnitureModule],
  controllers: [QuoteController],
  providers: [
    QuoteService,
    {
      provide: QuoteRepository,
      useClass: PrismaQuoteRepository,
    },
  ],
  exports: [QuoteService],
})
export class QuoteModule {}
