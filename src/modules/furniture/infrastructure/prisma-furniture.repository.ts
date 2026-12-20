import { Injectable } from '@nestjs/common';
import { Furniture } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateFurnitureData,
  FurnitureRepository,
  UpdateFurnitureData,
} from '../domain/furniture.repository';

@Injectable()
export class PrismaFurnitureRepository extends FurnitureRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateFurnitureData): Promise<Furniture> {
    return this.prisma.furniture.create({ data });
  }

  findAllByProject(projectId: string): Promise<Furniture[]> {
    return this.prisma.furniture.findMany({ where: { projectId }, orderBy: { createdAt: 'asc' } });
  }

  findById(id: string): Promise<Furniture | null> {
    return this.prisma.furniture.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateFurnitureData): Promise<Furniture> {
    return this.prisma.furniture.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.furniture.delete({ where: { id } });
  }
}
