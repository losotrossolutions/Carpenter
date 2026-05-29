import { Injectable } from '@nestjs/common';
import { Module as ModuleEntity } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateModuleItemData,
  ModuleItemRepository,
  UpdateModuleItemData,
} from '../domain/module-item.repository';

@Injectable()
export class PrismaModuleItemRepository extends ModuleItemRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateModuleItemData): Promise<ModuleEntity> {
    return this.prisma.module.create({
      data: {
        roomId: data.roomId,
        type: data.type,
        width: data.width,
        height: data.height,
        depth: data.depth,
        materialId: data.materialId,
        ...(data.posX !== undefined ? { posX: data.posX } : {}),
        ...(data.posZ !== undefined ? { posZ: data.posZ } : {}),
      },
    });
  }

  findAll(): Promise<ModuleEntity[]> {
    return this.prisma.module.findMany({ orderBy: { id: 'asc' } });
  }

  findById(id: string): Promise<ModuleEntity | null> {
    return this.prisma.module.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateModuleItemData): Promise<ModuleEntity> {
    return this.prisma.module.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.module.delete({ where: { id } });
  }
}
