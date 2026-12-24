import type { PrismaClient } from '@prisma/client';
import { EDGE_BANDING_ORDER, HARDWARE_ORDER, MATERIAL_ORDER } from '../domain/catalog-order';
import { toFurnitureCatalog } from '../domain/furniture-core.mapper';
import { pinFurnitureDefaults } from '../domain/pin-defaults';

export type BackfillClient = Pick<
  PrismaClient,
  'material' | 'edgeBanding' | 'hardware' | 'furniture'
>;

/** `skipped`: furniture that changed while the backfill was running, left untouched. */
export type BackfillResult = { total: number; updated: number; skipped: number };

/**
 * Saves the back panel material and hardware that every stored furniture resolves to with the
 * current catalog, so later catalog changes don't alter it. Idempotent.
 */
export async function backfillPinDefaults(prisma: BackfillClient): Promise<BackfillResult> {
  const [materials, edgeBandings, hardware] = await Promise.all([
    prisma.material.findMany({ orderBy: MATERIAL_ORDER }),
    prisma.edgeBanding.findMany({ orderBy: EDGE_BANDING_ORDER }),
    prisma.hardware.findMany({ orderBy: HARDWARE_ORDER }),
  ]);
  // With an empty catalog the normalization would save "no hardware" for good.
  if (materials.length === 0 || hardware.length === 0) {
    throw new Error('The catalog has no materials or no hardware: run the seed first');
  }
  const catalog = toFurnitureCatalog(materials, edgeBandings, hardware);

  const furniture = await prisma.furniture.findMany({ orderBy: { id: 'asc' } });
  const result: BackfillResult = { total: furniture.length, updated: 0, skipped: 0 };
  for (const row of furniture) {
    const data = pinFurnitureDefaults(row, catalog);
    if (!data) continue;
    const { count } = await prisma.furniture.updateMany({
      where: { id: row.id, updatedAt: row.updatedAt },
      data,
    });
    if (count === 0) result.skipped += 1;
    else result.updated += 1;
  }
  return result;
}
