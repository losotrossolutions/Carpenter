import { Injectable } from '@nestjs/common';
import { Furniture, Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateFurnitureData,
  FurnitureRepository,
  UpdateFurnitureData,
  UsedBy,
} from '../domain/furniture.repository';
import { buildUsedBy, USED_BY_LIMIT, UsedByRef } from '../domain/used-by';

type HardwareUsage = { id: string; kind: string; family: string | null };

// Conditions over "Furniture" shared by the count and the list of each catalog item.

function usesMaterial(materialId: string): Prisma.Sql {
  return Prisma.sql`"materialConfig"->>'defaultMaterialId' = ${materialId}
    OR "materialConfig"->>'frontsMaterialId' = ${materialId}
    OR "construction"#>>'{back,materialId}' = ${materialId}
    OR "construction"->'drawers'->>'boxMaterialId' = ${materialId}
    OR jsonb_path_exists(
         "materialConfig",
         '$.overrides.*.* ? (@ == $id)',
         jsonb_build_object('id', ${materialId}::text)
       )`;
}

function usesEdgeBanding(edgeBandingId: string): Prisma.Sql {
  return Prisma.sql`"edgeConfig"->>'defaultEdgeBandingId' = ${edgeBandingId}
    OR jsonb_path_exists(
         "edgeConfig",
         '$.overrides.*.* ? (@ == $id)',
         jsonb_build_object('id', ${edgeBandingId}::text)
       )`;
}

function usesHardware(hardware: HardwareUsage): Prisma.Sql {
  // A slide is also used when the furniture picked its family (the length is chosen by the engine).
  const family = hardware.kind === 'slide' ? hardware.family : null;
  return Prisma.sql`"hardwareConfig"->>'hingeId' = ${hardware.id}
    OR "hardwareConfig"->>'handleId' = ${hardware.id}
    OR (${family}::text IS NOT NULL AND "hardwareConfig"->>'slideFamily' = ${family}::text)`;
}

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

  countReferencingMaterial(materialId: string): Promise<number> {
    return this.countWhere(usesMaterial(materialId));
  }

  countReferencingEdgeBanding(edgeBandingId: string): Promise<number> {
    return this.countWhere(usesEdgeBanding(edgeBandingId));
  }

  countReferencingHardware(hardware: HardwareUsage): Promise<number> {
    return this.countWhere(usesHardware(hardware));
  }

  findReferencingMaterial(materialId: string): Promise<UsedBy[]> {
    return this.findWhere(usesMaterial(materialId));
  }

  findReferencingEdgeBanding(edgeBandingId: string): Promise<UsedBy[]> {
    return this.findWhere(usesEdgeBanding(edgeBandingId));
  }

  findReferencingHardware(hardware: HardwareUsage): Promise<UsedBy[]> {
    return this.findWhere(usesHardware(hardware));
  }

  private async countWhere(condition: Prisma.Sql): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ count: number }[]>(
      Prisma.sql`SELECT COUNT(*)::int AS count FROM "Furniture" WHERE ${condition}`,
    );
    return rows[0]?.count ?? 0;
  }

  private async findWhere(condition: Prisma.Sql): Promise<UsedBy[]> {
    const refs = await this.prisma.$queryRaw<UsedByRef[]>(
      Prisma.sql`SELECT f."id" AS "furnitureId", f."projectId", p."name" AS "projectName"
        FROM "Furniture" f
        JOIN "Project" p ON p."id" = f."projectId"
        WHERE ${condition}
        ORDER BY p."name", p."id", f."createdAt"
        LIMIT ${USED_BY_LIMIT}`,
    );
    // Every item of those projects: unnamed ones are numbered among all of their type.
    const projectFurniture = await this.prisma.furniture.findMany({
      where: { projectId: { in: [...new Set(refs.map((ref) => ref.projectId))] } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, projectId: true, type: true, name: true },
    });
    return buildUsedBy(refs, projectFurniture);
  }
}
