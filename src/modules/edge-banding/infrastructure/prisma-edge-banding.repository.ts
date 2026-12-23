import { Injectable } from '@nestjs/common';
import { EdgeBanding } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateEdgeBandingData,
  EdgeBandingRepository,
  UpdateEdgeBandingData,
} from '../domain/edge-banding.repository';

@Injectable()
export class PrismaEdgeBandingRepository extends EdgeBandingRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateEdgeBandingData): Promise<EdgeBanding> {
    return this.prisma.edgeBanding.create({ data });
  }

  findAll(): Promise<EdgeBanding[]> {
    return this.prisma.edgeBanding.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] });
  }

  findById(id: string): Promise<EdgeBanding | null> {
    return this.prisma.edgeBanding.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateEdgeBandingData): Promise<EdgeBanding> {
    return this.prisma.$transaction(async (tx) => {
      // Locks the row so the old price cannot change between this read and the write.
      await tx.$queryRaw`SELECT "id" FROM "EdgeBanding" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.edgeBanding.findUniqueOrThrow({ where: { id } });
      const updated = await tx.edgeBanding.update({ where: { id }, data });
      if (
        data.pricePerMeter !== undefined &&
        !updated.pricePerMeter.equals(current.pricePerMeter)
      ) {
        await tx.priceChange.create({
          data: {
            entity: 'edgeBanding',
            entityId: id,
            oldPrice: current.pricePerMeter,
            newPrice: updated.pricePerMeter,
          },
        });
      }
      return updated;
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.edgeBanding.delete({ where: { id } });
  }
}
