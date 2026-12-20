import { buildCutList, edgeBandingMetersById, type CutPiece } from './cutList';
import type { PanelRole } from './geometry';
import type { FurnitureCatalog, FurnitureModule } from './types';

/** Línea de tablero: una pieza del despiece (área de CORTE de una cara × precio/m²). */
export type BoardCostLine = CutPiece & {
  kind: 'board';
  materialName: string;
  unitPricePerM2: number;
  /** areaM2 × pricePerM2 (una cara), sin redondear. */
  cost: number;
};

/** Línea de tapacanto: los metros de un tipo de tapacanto en una pieza. */
export type EdgeCostLine = {
  kind: 'edge';
  moduleId: string;
  panelId: string;
  role: PanelRole;
  label: string;
  edgeBandingId: string;
  edgeBandingName: string;
  /** Largo de los lados enchapados más la merma por canto. */
  meters: number;
  unitPricePerMeter: number;
  /** meters × pricePerMeter, sin redondear al centavo. */
  cost: number;
};

export type CostLine = BoardCostLine | EdgeCostLine;

export type FurnitureCost = { lines: CostLine[]; total: number };

/**
 * Costo del mueble: Σ (área de corte de UNA cara × precio/m²) por pieza más, por pieza y tipo de
 * tapacanto, Σ (metros × precio/metro). Cada pieza va seguida de sus líneas de tapacanto.
 */
export function calculateFurnitureCost(
  mod: FurnitureModule,
  catalog: FurnitureCatalog,
): FurnitureCost {
  const lines: CostLine[] = [];
  for (const piece of buildCutList(mod, catalog)) {
    const mat = catalog.boards.find((m) => m.id === piece.materialId);
    const unitPricePerM2 = mat?.pricePerM2 ?? 0;
    lines.push({
      ...piece,
      kind: 'board',
      materialName: mat?.name ?? '—',
      unitPricePerM2,
      cost: piece.areaM2 * unitPricePerM2,
    });
    for (const [edgeBandingId, meters] of Object.entries(edgeBandingMetersById(piece))) {
      const edge = catalog.edges.find((e) => e.id === edgeBandingId);
      const unitPricePerMeter = edge?.pricePerMeter ?? 0;
      lines.push({
        kind: 'edge',
        moduleId: piece.moduleId,
        panelId: piece.panelId,
        role: piece.role,
        label: piece.label,
        edgeBandingId,
        edgeBandingName: edge?.name ?? '—',
        meters,
        unitPricePerMeter,
        // Metros a 4 decimales × precio a 2: el producto exacto tiene 6; se limpia el ruido float.
        cost: Math.round(meters * unitPricePerMeter * 1e6) / 1e6,
      });
    }
  }
  return { lines, total: lines.reduce((s, l) => s + l.cost, 0) };
}

/**
 * Redondea al centavo, medio hacia arriba. El `+ 1e-6` absorbe el ruido de coma flotante
 * (1.005 * 100 = 100.49999…) para que los medios centavos redondeen como en Decimal.
 */
export function roundMoney(n: number): number {
  return Math.round(n * 100 + 1e-6) / 100;
}
