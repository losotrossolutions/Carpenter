import { isDeepStrictEqual } from 'node:util';
import type { Furniture, Prisma } from '@prisma/client';
import type { FurnitureCatalog } from '@core/types';
import { furnitureToCoreModule } from './furniture-core.mapper';

/** Columns where the normalization pins the catalog defaults (back panel and hardware). */
export type PinnedDefaults = {
  construction: Prisma.InputJsonValue;
  hasBackPanel: boolean;
  hardwareConfig: Prisma.InputJsonValue;
};

/**
 * Normalizes a stored row with the current catalog. Returns the columns to save, as plain JSON,
 * or null when the row already holds them.
 */
export function pinFurnitureDefaults(
  row: Furniture,
  catalog: FurnitureCatalog,
): PinnedDefaults | null {
  const mod = furnitureToCoreModule(row, catalog);
  const pinned = JSON.parse(
    JSON.stringify({
      construction: mod.construction,
      hasBackPanel: mod.hasBackPanel,
      hardwareConfig: mod.hardwareConfig,
    }),
  ) as PinnedDefaults;
  const stored = {
    construction: row.construction,
    hasBackPanel: row.hasBackPanel,
    hardwareConfig: row.hardwareConfig,
  };
  return isDeepStrictEqual(stored, pinned) ? null : pinned;
}
