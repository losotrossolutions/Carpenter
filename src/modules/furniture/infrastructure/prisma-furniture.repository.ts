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

  async countReferencingMaterial(materialId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM "Furniture"
      WHERE "materialConfig"->>'defaultMaterialId' = ${materialId}
         OR "materialConfig"->>'frontsMaterialId' = ${materialId}
         OR "construction"#>>'{back,materialId}' = ${materialId}
         OR "construction"->'drawers'->>'boxMaterialId' = ${materialId}
         OR jsonb_path_exists(
              "materialConfig",
              '$.overrides.*.* ? (@ == $id)',
              jsonb_build_object('id', ${materialId}::text)
            )`;
    return rows[0]?.count ?? 0;
  }

  async countReferencingEdgeBanding(edgeBandingId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM "Furniture"
      WHERE "edgeConfig"->>'defaultEdgeBandingId' = ${edgeBandingId}
         OR jsonb_path_exists(
              "edgeConfig",
              '$.overrides.*.* ? (@ == $id)',
              jsonb_build_object('id', ${edgeBandingId}::text)
            )`;
    return rows[0]?.count ?? 0;
  }

  async countReferencingHardware(hardware: {
    id: string;
    kind: string;
    family: string | null;
  }): Promise<number> {
    // A slide is also used when the furniture picked its family (the length is chosen by the engine).
    const family = hardware.kind === 'slide' ? hardware.family : null;
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM "Furniture"
      WHERE "hardwareConfig"->>'hingeId' = ${hardware.id}
         OR "hardwareConfig"->>'handleId' = ${hardware.id}
         OR (${family}::text IS NOT NULL AND "hardwareConfig"->>'slideFamily' = ${family}::text)`;
    return rows[0]?.count ?? 0;
  }
}
