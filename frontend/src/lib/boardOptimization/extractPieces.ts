import { buildCutList } from '@core/cutList';
import type { FurnitureCatalog, FurnitureModule } from '@core/types';
import type { FlatPiece } from '@/lib/boardOptimization/types';

/**
 * Extrae piezas cortables del despiece del mueble (`buildCutList`, sin volúmenes de picking).
 * Opcionalmente filtra por espesor de tablero objetivo (tolerancia 2 mm).
 */
export function extractPieces(
  mod: FurnitureModule,
  catalog: FurnitureCatalog,
  options?: { boardThickness?: number; thicknessToleranceM?: number },
): FlatPiece[] {
  const tol = options?.thicknessToleranceM ?? 0.002;
  const targetT = options?.boardThickness;

  const out: FlatPiece[] = [];

  for (const piece of buildCutList(mod, catalog)) {
    // Medida de corte. El layout trabaja con ancho = menor y alto = mayor.
    const width = Math.min(piece.lengthM, piece.widthM);
    const height = Math.max(piece.lengthM, piece.widthM);
    if (width <= 0) continue;
    if (targetT !== undefined && Math.abs(piece.thicknessM - targetT) > tol) continue;

    out.push({
      id: `${piece.moduleId}:${piece.panelId}`,
      width,
      height,
      materialId: piece.materialId,
      moduleId: piece.moduleId,
      sourcePanelId: piece.panelId,
    });
  }

  return out;
}

/** Lista global: todos los módulos del taller. */
export function collectFlatPieces(
  modules: FurnitureModule[],
  catalog: FurnitureCatalog,
  options?: { boardThickness?: number; thicknessToleranceM?: number },
): FlatPiece[] {
  const all: FlatPiece[] = [];
  for (const m of modules) {
    all.push(...extractPieces(m, catalog, options));
  }
  return all;
}
