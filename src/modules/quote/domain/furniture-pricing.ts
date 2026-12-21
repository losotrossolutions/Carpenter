import { EdgeBanding, Hardware, Prisma, Quote } from '@prisma/client';
import { buildCutList, edgeBandingMetersById } from '@core/cutList';
import type { FurnitureCatalog, FurnitureModule } from '@core/types';
import {
  edgeBandingsToCatalog,
  hardwareToCatalog,
} from '../../furniture/domain/furniture-core.mapper';

type QuoteLineBase = {
  furnitureId: string;
  panelId: string;
  label: string;
  /** Board material id; on 'edge' lines, the EdgeBanding id. */
  materialId: string;
  /** Board material name; on 'edge' lines, the EdgeBanding name. */
  materialName: string;
  /** Price per m² for 'board' lines, price per metre for 'edge' lines. */
  unitPrice: string;
  cost: string;
};

/** Board line: one piece of a cut list, priced by the area of ONE face of its cut size. */
export type BoardQuoteLine = QuoteLineBase & {
  kind: 'board';
  /** Area of ONE face (m²). */
  areaM2: number;
};

/** Edge banding line: the metres of one edge banding type on one piece. */
export type EdgeQuoteLine = QuoteLineBase & {
  kind: 'edge';
  /** Banded length plus the waste per edge (m). */
  meters: number;
};

/** One priced line of a furniture cut list. Money values are strings with 2 decimals. */
export type QuoteLine = BoardQuoteLine | EdgeQuoteLine;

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
 * Prices every piece of every furniture as one-face cut area × material price per m², plus
 * the edge banding metres of each piece × price per metre.
 *
 * The total adds the unrounded amounts and rounds once at the end (ROUND_HALF_UP, 2 decimals),
 * so it is NOT the sum of the rounded `cost` strings of the lines.
 */
export function computeFurniturePricing(
  modules: readonly FurnitureModule[],
  materials: readonly MaterialPriceInput[],
  edgeBandings: readonly EdgeBanding[],
  hardware: readonly Hardware[] = [],
): FurniturePricing {
  const edgeById = new Map(edgeBandings.map((e) => [e.id, e]));
  const byId = new Map(materials.map((m) => [m.id, m]));
  const catalog: FurnitureCatalog = {
    boards: materials.map((m) => ({
      id: m.id,
      name: m.name,
      thickness: m.thickness,
      pricePerM2: Number(m.price),
    })),
    edges: edgeBandingsToCatalog(edgeBandings),
    hardware: hardwareToCatalog(hardware),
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
        kind: 'board',
        furnitureId: mod.id,
        panelId: piece.panelId,
        label: piece.label,
        materialId: piece.materialId,
        materialName: material?.name ?? '—',
        areaM2: piece.areaM2,
        unitPrice: unitPrice.toFixed(2),
        cost: cost.toFixed(2),
      });
      // Meters are already rounded to 0.1 mm by the engine, so Decimal gets the exact value.
      for (const [edgeId, meters] of Object.entries(edgeBandingMetersById(piece))) {
        const edge = edgeById.get(edgeId);
        const unitPrice = edge?.pricePerMeter ?? new Prisma.Decimal(0);
        const edgeCost = new Prisma.Decimal(meters).mul(unitPrice);
        total = total.add(edgeCost);
        lines.push({
          kind: 'edge',
          furnitureId: mod.id,
          panelId: piece.panelId,
          label: piece.label,
          materialId: edgeId,
          materialName: edge?.name ?? '—',
          meters,
          unitPrice: unitPrice.toFixed(2),
          cost: edgeCost.toFixed(2),
        });
      }
    }
  }
  return { lines, total: total.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP) };
}
