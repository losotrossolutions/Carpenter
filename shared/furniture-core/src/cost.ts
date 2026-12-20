import { buildCutList, type CutPiece } from './cutList';
import type { BoardMaterialRef, FurnitureModule } from './types';

export type CostLine = CutPiece & {
  materialName: string;
  unitPricePerM2: number;
  /** areaM2 × pricePerM2 (una cara), sin redondear. */
  cost: number;
};

export type FurnitureCost = { lines: CostLine[]; total: number };

/** Costo del mueble: Σ (área de UNA cara × precio/m²) por pieza del despiece. */
export function calculateFurnitureCost(
  mod: FurnitureModule,
  catalog: readonly BoardMaterialRef[],
): FurnitureCost {
  const lines = buildCutList(mod, catalog).map((piece): CostLine => {
    const mat = catalog.find((m) => m.id === piece.materialId);
    const unitPricePerM2 = mat?.pricePerM2 ?? 0;
    return {
      ...piece,
      materialName: mat?.name ?? '—',
      unitPricePerM2,
      cost: piece.areaM2 * unitPricePerM2,
    };
  });
  return { lines, total: lines.reduce((s, l) => s + l.cost, 0) };
}

/**
 * Redondea al centavo, medio hacia arriba. El `+ 1e-6` absorbe el ruido de coma flotante
 * (1.005 * 100 = 100.49999…) para que los medios centavos redondeen como en Decimal.
 */
export function roundMoney(n: number): number {
  return Math.round(n * 100 + 1e-6) / 100;
}
