import { Module } from '@nestjs/common';
import { QuoteModule } from '../quote/quote.module';
import { RoomService } from './application/room.service';
import { RoomRepository } from './domain/room.repository';
import { PrismaRoomRepository } from './infrastructure/prisma-room.repository';
import { RoomController } from './presentation/room.controller';

@Module({
  imports: [QuoteModule],
  controllers: [RoomController],
  providers: [
    RoomService,
    {
      provide: RoomRepository,
      useClass: PrismaRoomRepository,
    },
  ],
  exports: [RoomService],
})
export class RoomModule {}
