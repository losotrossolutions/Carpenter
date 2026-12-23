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
    return this.prisma.$transaction(async (tx) => {
      // Locks the row so the old price cannot change between this read and the write.
      await tx.$queryRaw`SELECT "id" FROM "Material" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.material.findUniqueOrThrow({ where: { id } });
      const updated = await tx.material.update({ where: { id }, data });
      if (data.price !== undefined && !updated.price.equals(current.price)) {
        await tx.priceChange.create({
          data: {
            entity: 'material',
            entityId: id,
            oldPrice: current.price,
            newPrice: updated.price,
          },
        });
      }
      return updated;
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.material.delete({ where: { id } });
  }
}
