import { resolveConstruction } from './construction';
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
  /** Observaciones para el taller (ranuras). */
  notes?: string[];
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

/** Limpia el ruido de coma flotante: medidas a 0,1 mm (1e-4 m). */
function roundM(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

/** Eje del espesor según el rol: laterales y tabiques en X, tapas y baldas en Y, fondo en Z. */
function thicknessAxis(role: PanelRole): 0 | 1 | 2 {
  switch (role) {
    case 'sideLeft':
    case 'sideRight':
    case 'divider':
      return 0;
    case 'back':
      return 2;
    default:
      return 1;
  }
}

/** Milímetros con a lo sumo 1 decimal y coma decimal. */
function mmText(m: number): string {
  return String(Math.round(m * 1e4) / 10).replace('.', ',');
}

/**
 * Despiece del mueble: una pieza por panel, sin los volúmenes de picking (`compartmentHit`).
 * El espesor es la dimensión del eje que corresponde al rol; de las otras dos, la mayor es el
 * largo y la menor el ancho.
 */
export function buildCutList(
  mod: FurnitureModule,
  catalog: readonly BoardMaterialRef[],
): CutPiece[] {
  const pieces: CutPiece[] = [];
  const { back } = resolveConstruction(mod);
  const grooveNote = `Ranura trasera ${mmText(back.grooveDepth)} mm a ${mmText(back.grooveOffset)} mm del canto`;
  for (const p of buildFurniturePanels(mod)) {
    if (p.role === 'compartmentHit') continue;
    const axis = thicknessAxis(p.role);
    const thicknessM = roundM(p.size[axis]);
    const [widthM, lengthM] = p.size
      .filter((_, i) => i !== axis)
      .sort((a, b) => a - b)
      .map(roundM);
    const grooved =
      back.type === 'grooved' &&
      (p.role === 'sideLeft' || p.role === 'sideRight' || p.role === 'top' || p.role === 'bottom');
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
      ...(grooved ? { notes: [grooveNote] } : {}),
    });
  }
  return pieces;
}
