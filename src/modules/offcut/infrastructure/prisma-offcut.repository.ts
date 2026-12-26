import { Injectable } from '@nestjs/common';
import { Offcut } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CreateOffcutData, OffcutRepository, UpdateOffcutData } from '../domain/offcut.repository';

@Injectable()
export class PrismaOffcutRepository extends OffcutRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateOffcutData): Promise<Offcut> {
    return this.prisma.offcut.create({ data });
  }

  async findAll(materialId?: string): Promise<Offcut[]> {
    const rows = await this.prisma.offcut.findMany({
      where: { materialId },
      orderBy: [
        // Same order as the material catalog (MATERIAL_ORDER): name, then id.
        { material: { name: 'asc' } },
        { materialId: 'asc' },
        { id: 'asc' },
      ],
    });
    // Prisma cannot order by area: sort in memory, keeping the order of the boards.
    const boards = [...new Set(rows.map((o) => o.materialId))];
    const area = (o: Offcut) => o.lengthM * o.widthM;
    return rows.sort(
      (a, b) =>
        boards.indexOf(a.materialId) - boards.indexOf(b.materialId) ||
        area(a) - area(b) ||
        a.id.localeCompare(b.id),
    );
  }

  findById(id: string): Promise<Offcut | null> {
    return this.prisma.offcut.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateOffcutData): Promise<Offcut> {
    return this.prisma.offcut.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.offcut.delete({ where: { id } });
  }
}
