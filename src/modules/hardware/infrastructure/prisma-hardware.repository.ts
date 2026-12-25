import { Injectable } from '@nestjs/common';
import { Hardware, Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateHardwareData,
  HardwareRepository,
  UpdateHardwareData,
} from '../domain/hardware.repository';

/** Prisma does not take a plain null in a Json column: it needs `Prisma.DbNull`. */
function toRow<T extends { drilling?: Prisma.InputJsonValue | null }>({ drilling, ...data }: T) {
  return drilling === undefined ? data : { ...data, drilling: drilling ?? Prisma.DbNull };
}

@Injectable()
export class PrismaHardwareRepository extends HardwareRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateHardwareData): Promise<Hardware> {
    return this.prisma.hardware.create({ data: toRow(data) as Prisma.HardwareCreateInput });
  }

  findAll(): Promise<Hardware[]> {
    return this.prisma.hardware.findMany({
      orderBy: [{ kind: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    });
  }

  findById(id: string): Promise<Hardware | null> {
    return this.prisma.hardware.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateHardwareData): Promise<Hardware> {
    return this.prisma.$transaction(async (tx) => {
      // Locks the row so the old price cannot change between this read and the write.
      await tx.$queryRaw`SELECT "id" FROM "Hardware" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.hardware.findUniqueOrThrow({ where: { id } });
      const updated = await tx.hardware.update({ where: { id }, data: toRow(data) });
      if (data.price !== undefined && !updated.price.equals(current.price)) {
        await tx.priceChange.create({
          data: {
            entity: 'hardware',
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
    await this.prisma.hardware.delete({ where: { id } });
  }
}
