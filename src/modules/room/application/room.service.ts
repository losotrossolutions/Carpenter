import { Injectable, NotFoundException } from '@nestjs/common';
import { Room } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { QuoteService } from '../../quote/application/quote.service';
import { CreateRoomDto } from '../dto/create-room.dto';
import { UpdateRoomDto } from '../dto/update-room.dto';
import { RoomRepository } from '../domain/room.repository';

@Injectable()
export class RoomService {
  constructor(
    private readonly roomRepository: RoomRepository,
    private readonly prisma: PrismaService,
    private readonly quoteService: QuoteService,
  ) {}

  async create(dto: CreateRoomDto): Promise<Room> {
    await this.ensureProjectExists(dto.projectId);
    return this.roomRepository.create({
      projectId: dto.projectId,
      width: dto.width,
      height: dto.height,
      depth: dto.depth,
    });
  }

  findAll(): Promise<Room[]> {
    return this.roomRepository.findAll();
  }

  async findOne(id: string): Promise<Room> {
    const room = await this.roomRepository.findById(id);
    if (!room) {
      throw new NotFoundException(`Room with id ${id} not found`);
    }
    return room;
  }

  async update(id: string, dto: UpdateRoomDto): Promise<Room> {
    await this.ensureExists(id);
    if (dto.projectId) {
      await this.ensureProjectExists(dto.projectId);
    }
    const before = await this.roomRepository.findById(id);
    const updated = await this.roomRepository.update(id, dto);
    const projectIds = new Set<string>([before!.projectId]);
    if (dto.projectId) {
      projectIds.add(dto.projectId);
    }
    for (const projectId of projectIds) {
      await this.quoteService.calculateQuote(projectId);
    }
    return updated;
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    const room = await this.roomRepository.findById(id);
    const projectId = room!.projectId;
    await this.roomRepository.delete(id);
    await this.quoteService.calculateQuote(projectId);
  }

  private async ensureExists(id: string): Promise<void> {
    const exists = await this.roomRepository.findById(id);
    if (!exists) {
      throw new NotFoundException(`Room with id ${id} not found`);
    }
  }

  private async ensureProjectExists(projectId: string): Promise<void> {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException(`Project with id ${projectId} not found`);
    }
  }
}
