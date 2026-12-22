import { Module } from '@nestjs/common';
import { BusinessProfileModule } from '../business-profile/business-profile.module';
import { FurnitureModule } from '../furniture/furniture.module';
import { ClientQuoteService } from './application/client-quote.service';
import { IssuedQuoteRepository } from './domain/issued-quote.repository';
import { PrismaIssuedQuoteRepository } from './infrastructure/prisma-issued-quote.repository';
import { ClientQuoteController } from './presentation/client-quote.controller';
import { IssuedQuoteController } from './presentation/issued-quote.controller';

@Module({
  imports: [FurnitureModule, BusinessProfileModule],
  controllers: [ClientQuoteController, IssuedQuoteController],
  providers: [
    ClientQuoteService,
    {
      provide: IssuedQuoteRepository,
      useClass: PrismaIssuedQuoteRepository,
    },
  ],
})
export class ClientQuoteModule {}
