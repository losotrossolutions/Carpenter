import { buildFurniturePanels } from '@core/geometry';
import { resolveBoardMaterialId } from '@core/materials';
import type { BoardMaterialRef, FurnitureModule } from '@core/types';
import type { FlatPiece } from '@/lib/boardOptimization/types';

/** Las dos mayores dimensiones del prisma = rectángulo de corte en vista plana. */
export function panelSizeToCutRectangle(size: [number, number, number]): { width: number; height: number } {
  const s = [...size].sort((x, y) => x - y);
  return { width: s[1], height: s[2] };
}

function smallestDim(size: [number, number, number]): number {
  return Math.min(size[0], size[1], size[2]);
}

/**
 * Extrae piezas cortables desde la geometría del mueble (paneles reales, sin volúmenes de acierto 3D).
 * Opcionalmente filtra por espesor de tablero objetivo (tolerancia 2 mm).
 */
export function extractPieces(
  mod: FurnitureModule,
  catalog: readonly BoardMaterialRef[],
  options?: { boardThickness?: number; thicknessToleranceM?: number },
): FlatPiece[] {
  const panels = buildFurniturePanels(mod);
  const tol = options?.thicknessToleranceM ?? 0.002;
  const targetT = options?.boardThickness;

  const out: FlatPiece[] = [];

  for (const panel of panels) {
    if (panel.role === 'compartmentHit') continue;

    const { width, height } = panelSizeToCutRectangle(panel.size);
    if (width <= 0 || height <= 0) continue;

    if (targetT !== undefined) {
      const tMin = smallestDim(panel.size);
      if (Math.abs(tMin - targetT) > tol) continue;
    }

    out.push({
      id: `${mod.id}:${panel.id}`,
      width,
      height,
      materialId: resolveBoardMaterialId(mod, panel, catalog),
      moduleId: mod.id,
      sourcePanelId: panel.id,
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
