import { Module } from '@nestjs/common';
import { MaterialModule } from '../material/material.module';
import { OffcutService } from './application/offcut.service';
import { OffcutRepository } from './domain/offcut.repository';
import { PrismaOffcutRepository } from './infrastructure/prisma-offcut.repository';
import { OffcutController } from './presentation/offcut.controller';

@Module({
  imports: [MaterialModule],
  controllers: [OffcutController],
  providers: [
    OffcutService,
    {
      provide: OffcutRepository,
      useClass: PrismaOffcutRepository,
    },
  ],
  exports: [OffcutService, OffcutRepository],
})
export class OffcutModule {}
