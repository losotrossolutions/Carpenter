import { EdgeBanding, Hardware, Prisma, Quote } from '@prisma/client';
import { buildCutList, edgeBandingMetersById } from '@core/cutList';
import { hardwareList } from '@core/hardware';
import type { FurnitureCatalog, FurnitureModule, HardwareKind, HardwareUnit } from '@core/types';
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

/** Hardware line: the quantity of one hinge, slide pair or handle of a furniture. */
export type HardwareQuoteLine = {
  kind: 'hardware';
  furnitureId: string;
  hardwareId: string;
  name: string;
  hardwareKind: HardwareKind;
  qty: number;
  unit: HardwareUnit;
  /** Price per sale unit (unit or pair). */
  unitPrice: string;
  cost: string;
};

/** One priced line of a furniture. Money values are strings with 2 decimals. */
export type QuoteLine = BoardQuoteLine | EdgeQuoteLine | HardwareQuoteLine;

export type MaterialPriceInput = {
  id: string;
  name: string;
  thickness: number;
  price: Prisma.Decimal;
  /** Medidas de la placa (m); el precio no las usa. Sin ellas, 2,75 × 1,83. */
  boardWidth?: number;
  boardHeight?: number;
  hasGrain?: boolean;
};

/** Quote with its priced lines; the lines are computed on demand and not persisted. */
export type QuoteWithLines = Quote & { lines: QuoteLine[] };

export type FurniturePricing = {
  lines: QuoteLine[];
  total: Prisma.Decimal;
  /** Cost of each furniture by id, unrounded. */
  byFurniture: Record<string, Prisma.Decimal>;
};

/**
 * Prices every piece of every furniture as one-face cut area × material price per m², plus
 * the edge banding metres of each piece × price per metre, plus each hardware item's
 * quantity × its price per sale unit.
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
      boardLengthM: Math.max(m.boardWidth ?? 2.75, m.boardHeight ?? 1.83),
      boardWidthM: Math.min(m.boardWidth ?? 2.75, m.boardHeight ?? 1.83),
      hasGrain: m.hasGrain ?? false,
    })),
    edges: edgeBandingsToCatalog(edgeBandings),
    hardware: hardwareToCatalog(hardware),
  };
  const hardwareById = new Map(hardware.map((h) => [h.id, h]));
  const lines: QuoteLine[] = [];
  let total = new Prisma.Decimal(0);
  const byFurniture: Record<string, Prisma.Decimal> = {};
  for (const mod of modules) {
    const totalBefore = total;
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
    for (const item of hardwareList(mod, catalog)) {
      const unitPrice = hardwareById.get(item.hardwareId)?.price ?? new Prisma.Decimal(0);
      const hardwareCost = new Prisma.Decimal(item.qty).mul(unitPrice);
      total = total.add(hardwareCost);
      lines.push({
        kind: 'hardware',
        furnitureId: mod.id,
        hardwareId: item.hardwareId,
        name: item.name,
        hardwareKind: item.kind,
        qty: item.qty,
        unit: item.unit,
        unitPrice: unitPrice.toFixed(2),
        cost: hardwareCost.toFixed(2),
      });
    }
    byFurniture[mod.id] = total.sub(totalBefore);
  }
  return { lines, total: total.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP), byFurniture };
}
