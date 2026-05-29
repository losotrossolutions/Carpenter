import { Injectable } from '@nestjs/common';
import { Room } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateRoomData,
  RoomRepository,
  UpdateRoomData,
} from '../domain/room.repository';

@Injectable()
export class PrismaRoomRepository extends RoomRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateRoomData): Promise<Room> {
    return this.prisma.room.create({ data });
  }

  findAll(): Promise<Room[]> {
    return this.prisma.room.findMany({ orderBy: { id: 'asc' } });
  }

  findById(id: string): Promise<Room | null> {
    return this.prisma.room.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateRoomData): Promise<Room> {
    return this.prisma.room.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.room.delete({ where: { id } });
  }
}
