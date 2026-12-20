import { buildCutList } from '@core/cutList';
import type { BoardMaterialRef, FurnitureModule } from '@core/types';
import type { FlatPiece } from '@/lib/boardOptimization/types';

/**
 * Extrae piezas cortables del despiece del mueble (`buildCutList`, sin volúmenes de picking).
 * Opcionalmente filtra por espesor de tablero objetivo (tolerancia 2 mm).
 */
export function extractPieces(
  mod: FurnitureModule,
  catalog: readonly BoardMaterialRef[],
  options?: { boardThickness?: number; thicknessToleranceM?: number },
): FlatPiece[] {
  const tol = options?.thicknessToleranceM ?? 0.002;
  const targetT = options?.boardThickness;

  const out: FlatPiece[] = [];

  for (const piece of buildCutList(mod, catalog)) {
    if (piece.widthM <= 0 || piece.lengthM <= 0) continue;
    if (targetT !== undefined && Math.abs(piece.thicknessM - targetT) > tol) continue;

    out.push({
      id: `${piece.moduleId}:${piece.panelId}`,
      width: piece.widthM,
      height: piece.lengthM,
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
  catalog: readonly BoardMaterialRef[],
  options?: { boardThickness?: number; thicknessToleranceM?: number },
): FlatPiece[] {
  const all: FlatPiece[] = [];
  for (const m of modules) {
    all.push(...extractPieces(m, catalog, options));
  }
  return all;
}
