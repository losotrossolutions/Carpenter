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
  }>;
  const back = raw.back ?? {};
  const shelves = raw.shelves ?? {};
  const fronts = raw.fronts ?? {};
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
  };
  if (typeof back.materialId === 'string' && back.materialId !== '') {
    result.back.materialId = back.materialId;
  }
  return result;
}

/** Ajusta el tipo de trasera a `hasBackPanel`; devuelve `c` si ya es coherente. */
export function withBackPanel(c: FurnitureConstruction, hasBackPanel: boolean): FurnitureConstruction {
  if ((c.back.type !== 'none') === hasBackPanel) return c;
  return {
    ...c,
    back: { ...c.back, type: hasBackPanel ? DEFAULT_CONSTRUCTION.back.type : 'none' },
  };
}
