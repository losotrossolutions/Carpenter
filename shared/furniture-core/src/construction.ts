import { CONSTRUCTION_LIMITS, DEFAULT_CONSTRUCTION } from './types';
import type { FurnitureConstruction, FurnitureModule } from './types';

const BACK_TYPES: readonly FurnitureConstruction['back']['type'][] = ['none', 'nailed', 'grooved'];

/** Número válido dentro de `limits`, redondeado a 0,1 mm; si no es número usa `fallback`. */
function cleanNumber(v: unknown, limits: { min: number; max: number }, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  const clamped = Math.min(limits.max, Math.max(limits.min, v));
  return Math.round(clamped * 1e4) / 1e4;
}

/**
 * Construcción completa y válida a partir de datos que pueden venir incompletos (JSON viejo
 * o parcial). Sin `construction`, `hasBackPanel === false` conserva el mueble sin trasera.
 * Devuelve siempre un objeto nuevo.
 */
export function resolveConstruction(
  mod: Pick<FurnitureModule, 'construction' | 'hasBackPanel'>,
): FurnitureConstruction {
  const raw = (mod.construction ?? {}) as Partial<{
    back: Partial<FurnitureConstruction['back']>;
    shelves: Partial<FurnitureConstruction['shelves']>;
    fronts: Partial<FurnitureConstruction['fronts']>;
    drawers: Partial<FurnitureConstruction['drawers']>;
  }>;
  const back = raw.back ?? {};
  const shelves = raw.shelves ?? {};
  const fronts = raw.fronts ?? {};
  const drawers = raw.drawers ?? {};
  const def = DEFAULT_CONSTRUCTION;
  const type = BACK_TYPES.includes(back.type as FurnitureConstruction['back']['type'])
    ? (back.type as FurnitureConstruction['back']['type'])
    : mod.hasBackPanel === false
      ? 'none'
      : def.back.type;
  const result: FurnitureConstruction = {
    back: {
      type,
      thickness: cleanNumber(back.thickness, CONSTRUCTION_LIMITS.backThickness, def.back.thickness),
      grooveDepth: cleanNumber(back.grooveDepth, CONSTRUCTION_LIMITS.grooveDepth, def.back.grooveDepth),
      grooveOffset: cleanNumber(
        back.grooveOffset,
        CONSTRUCTION_LIMITS.grooveOffset,
        def.back.grooveOffset,
      ),
    },
    shelves: {
      frontSetback: cleanNumber(
        shelves.frontSetback,
        CONSTRUCTION_LIMITS.shelfFrontSetback,
        def.shelves.frontSetback,
      ),
      widthClearance: cleanNumber(
        shelves.widthClearance,
        CONSTRUCTION_LIMITS.shelfWidthClearance,
        def.shelves.widthClearance,
      ),
    },
    fronts: {
      gap: cleanNumber(fronts.gap, CONSTRUCTION_LIMITS.frontGap, def.fronts.gap),
    },
    drawers: {
      heightReduction: cleanNumber(
        drawers.heightReduction,
        CONSTRUCTION_LIMITS.drawerHeightReduction,
        def.drawers.heightReduction,
      ),
    },
  };
  if (typeof drawers.boxMaterialId === 'string' && drawers.boxMaterialId !== '') {
    result.drawers.boxMaterialId = drawers.boxMaterialId;
  }
  if (typeof back.materialId === 'string' && back.materialId !== '') {
    result.back.materialId = back.materialId;
  }
  return result;
}

/**
 * Fondo interior (m): de la cara del frente a la trasera. Es el mismo que usan los tabiques:
 * `D − tb` con trasera clavada, `D − grooveOffset − tb` en ranura y `D` sin trasera.
 */
export function interiorDepth(
  mod: Pick<FurnitureModule, 'construction' | 'hasBackPanel' | 'depth'>,
): number {
  const { back } = resolveConstruction(mod);
  if (back.type === 'nailed') return mod.depth - back.thickness;
  if (back.type === 'grooved') return mod.depth - back.grooveOffset - back.thickness;
  return mod.depth;
}

/** Ajusta el tipo de trasera a `hasBackPanel`; devuelve `c` si ya es coherente. */
export function withBackPanel(c: FurnitureConstruction, hasBackPanel: boolean): FurnitureConstruction {
  if ((c.back.type !== 'none') === hasBackPanel) return c;
  return {
    ...c,
    back: { ...c.back, type: hasBackPanel ? DEFAULT_CONSTRUCTION.back.type : 'none' },
  };
}
