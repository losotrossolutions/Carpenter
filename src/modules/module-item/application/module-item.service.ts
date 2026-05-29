import { Injectable, NotFoundException } from '@nestjs/common';
import { Module as ModuleEntity } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { QuoteService } from '../../quote/application/quote.service';
import { CreateModuleItemDto } from '../dto/create-module-item.dto';
import { UpdateModuleItemDto } from '../dto/update-module-item.dto';
import { ModuleItemRepository } from '../domain/module-item.repository';

@Injectable()
export class ModuleItemService {
  constructor(
    private readonly moduleItemRepository: ModuleItemRepository,
    private readonly prisma: PrismaService,
    private readonly quoteService: QuoteService,
  ) {}

  async create(dto: CreateModuleItemDto): Promise<ModuleEntity> {
    await this.ensureRoomExists(dto.roomId);
    await this.ensureMaterialExists(dto.materialId);
    const room = await this.prisma.room.findUniqueOrThrow({
      where: { id: dto.roomId },
      select: { projectId: true },
    });
    const created = await this.moduleItemRepository.create({
      roomId: dto.roomId,
      type: dto.type,
      width: dto.width,
      height: dto.height,
      depth: dto.depth,
      materialId: dto.materialId,
      posX: dto.posX,
      posZ: dto.posZ,
    });
    await this.quoteService.calculateQuote(room.projectId);
    return created;
  }

  findAll(): Promise<ModuleEntity[]> {
    return this.moduleItemRepository.findAll();
  }

  async findOne(id: string): Promise<ModuleEntity> {
    const item = await this.moduleItemRepository.findById(id);
    if (!item) {
      throw new NotFoundException(`Module with id ${id} not found`);
    }
    return item;
  }

  async update(id: string, dto: UpdateModuleItemDto): Promise<ModuleEntity> {
    await this.ensureExists(id);
    if (dto.roomId) {
      await this.ensureRoomExists(dto.roomId);
    }
    if (dto.materialId) {
      await this.ensureMaterialExists(dto.materialId);
    }
    const before = await this.prisma.module.findUniqueOrThrow({
      where: { id },
      include: { room: { select: { projectId: true } } },
    });
    const updated = await this.moduleItemRepository.update(id, dto);
    const after = await this.prisma.module.findUniqueOrThrow({
      where: { id },
      include: { room: { select: { projectId: true } } },
    });
    const projectIds = new Set([before.room.projectId, after.room.projectId]);
    for (const projectId of projectIds) {
      await this.quoteService.calculateQuote(projectId);
    }
    return updated;
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    const snapshot = await this.prisma.module.findUniqueOrThrow({
      where: { id },
      include: { room: { select: { projectId: true } } },
    });
    await this.moduleItemRepository.delete(id);
    await this.quoteService.calculateQuote(snapshot.room.projectId);
  }

  private async ensureExists(id: string): Promise<void> {
    const exists = await this.moduleItemRepository.findById(id);
    if (!exists) {
      throw new NotFoundException(`Module with id ${id} not found`);
    }
  }

  private async ensureRoomExists(roomId: string): Promise<void> {
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) {
      throw new NotFoundException(`Room with id ${roomId} not found`);
    }
  }

  private async ensureMaterialExists(materialId: string): Promise<void> {
    const material = await this.prisma.material.findUnique({ where: { id: materialId } });
    if (!material) {
      throw new NotFoundException(`Material with id ${materialId} not found`);
    }
  }
}
