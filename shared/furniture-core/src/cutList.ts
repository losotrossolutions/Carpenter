import { buildFurniturePanels, type PanelRole, type PanelSpec } from './geometry';
import { resolveBoardMaterialId } from './materials';
import type { BoardMaterialRef, FurnitureModule } from './types';

/** Pieza del despiece (medidas de corte en m). */
export type CutPiece = {
  moduleId: string;
  /** Id fijo: panel-left, separator-1, shelf-b0-<cid>… */
  panelId: string;
  role: PanelRole;
  /** «Lateral I», «Tabique 1», «Balda»… */
  label: string;
  /** Mayor de las dos dimensiones de la cara. */
  lengthM: number;
  /** Menor de las dos dimensiones de la cara. */
  widthM: number;
  thicknessM: number;
  materialId: string;
  /** lengthM × widthM (UNA cara). */
  areaM2: number;
};

/** Etiqueta legible de un panel (despiece, costo y UI). */
export function labelForPanel(p: PanelSpec): string {
  switch (p.role) {
    case 'sideLeft':
      return 'Lateral I';
    case 'sideRight':
      return 'Lateral D';
    case 'top':
      return 'Tapa';
    case 'bottom':
      return 'Base';
    case 'back':
      return 'Fondo';
    case 'divider': {
      const m = /^separator-(\d+)$/.exec(p.id);
      return m ? `Tabique ${m[1]}` : p.id;
    }
    case 'shelf':
      return 'Balda';
    default:
      return p.id;
  }
}

/** Limpia el ruido de coma flotante: medidas a 1e-6 m. */
function roundM(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/**
 * Despiece del mueble: una pieza por panel, sin los volúmenes de picking (`compartmentHit`).
 * De las 3 dimensiones del panel, la menor es el espesor, la media el ancho y la mayor el largo.
 */
export function buildCutList(
  mod: FurnitureModule,
  catalog: readonly BoardMaterialRef[],
): CutPiece[] {
  const pieces: CutPiece[] = [];
  for (const p of buildFurniturePanels(mod)) {
    if (p.role === 'compartmentHit') continue;
    const [thicknessM, widthM, lengthM] = [...p.size].sort((a, b) => a - b).map(roundM);
    pieces.push({
      moduleId: mod.id,
      panelId: p.id,
      role: p.role,
      label: labelForPanel(p),
      lengthM,
      widthM,
      thicknessM,
      materialId: resolveBoardMaterialId(mod, p, catalog),
      // Se redondea a 1e-10 para que el backend, al pasarlo a Decimal, obtenga el mismo importe.
      areaM2: Math.round(lengthM * widthM * 1e10) / 1e10,
    });
  }
  return pieces;
}
