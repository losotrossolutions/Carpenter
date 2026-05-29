import { Injectable } from '@nestjs/common';
import { Material } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateMaterialData,
  MaterialRepository,
  UpdateMaterialData,
} from '../domain/material.repository';

@Injectable()
export class PrismaMaterialRepository extends MaterialRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateMaterialData): Promise<Material> {
    return this.prisma.material.create({ data });
  }

  findAll(): Promise<Material[]> {
    return this.prisma.material.findMany({ orderBy: { name: 'asc' } });
  }

  findById(id: string): Promise<Material | null> {
    return this.prisma.material.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateMaterialData): Promise<Material> {
    return this.prisma.material.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.material.delete({ where: { id } });
  }
}
