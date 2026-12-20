import { EdgeBanding, Prisma, Quote } from '@prisma/client';
import { buildCutList } from '@core/cutList';
import type { FurnitureCatalog, FurnitureModule } from '@core/types';
import { edgeBandingsToCatalog } from '../../furniture/domain/furniture-core.mapper';

/** One priced piece of a furniture cut list. Money values are strings with 2 decimals. */
export type QuoteLine = {
  furnitureId: string;
  panelId: string;
  label: string;
  materialId: string;
  materialName: string;
  /** Area of ONE face (m²). */
  areaM2: number;
  /** Material price per m². */
  unitPrice: string;
  cost: string;
};

export type MaterialPriceInput = {
  id: string;
  name: string;
  thickness: number;
  price: Prisma.Decimal;
};

/** Quote with its priced lines; the lines are computed on demand and not persisted. */
export type QuoteWithLines = Quote & { lines: QuoteLine[] };

export type FurniturePricing = { lines: QuoteLine[]; total: Prisma.Decimal };

/**
 * Prices every piece of every furniture as one-face area × material price per m².
 *
 * The total adds the unrounded amounts and rounds once at the end (ROUND_HALF_UP, 2 decimals),
 * so it is NOT the sum of the rounded `cost` strings of the lines.
 */
export function computeFurniturePricing(
  modules: readonly FurnitureModule[],
  materials: readonly MaterialPriceInput[],
  edgeBandings: readonly EdgeBanding[],
): FurniturePricing {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const catalog: FurnitureCatalog = {
    boards: materials.map((m) => ({
      id: m.id,
      name: m.name,
      thickness: m.thickness,
      pricePerM2: Number(m.price),
    })),
    edges: edgeBandingsToCatalog(edgeBandings),
  };
  const lines: QuoteLine[] = [];
  let total = new Prisma.Decimal(0);
  for (const mod of modules) {
    for (const piece of buildCutList(mod, catalog)) {
      const material = byId.get(piece.materialId);
      const unitPrice = material?.price ?? new Prisma.Decimal(0);
      const cost = new Prisma.Decimal(piece.areaM2).mul(unitPrice);
      total = total.add(cost);
      lines.push({
        furnitureId: mod.id,
        panelId: piece.panelId,
        label: piece.label,
        materialId: piece.materialId,
        materialName: material?.name ?? '—',
        areaM2: piece.areaM2,
        unitPrice: unitPrice.toFixed(2),
        cost: cost.toFixed(2),
      });
    }
  }
  return { lines, total: total.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP) };
}
