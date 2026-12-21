import type { FurnitureCatalog, HardwareConfig, HardwareKind, HardwareRef } from './types';

/** Holgura que se deja entre el largo de la corredera y el fondo interior (m). */
export const SLIDE_DEPTH_MARGIN_M = 0.01;

/** Holgura lateral por defecto (m) si la corredera no trae `sideClearanceM`. */
export const DEFAULT_SLIDE_SIDE_CLEARANCE_M = 0.0125;

function byName(a: HardwareRef, b: HardwareRef): number {
  return a.name.localeCompare(b.name, 'es') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Correderas del catálogo con largo y familia, ordenadas por nombre. */
function slidesOf(catalog: Pick<FurnitureCatalog, 'hardware'>): HardwareRef[] {
  return catalog.hardware
    .filter((h) => h.kind === 'slide' && h.family !== null && h.lengthM !== null)
    .sort(byName);
}

/** Familias de correderas del catálogo, sin repetir y en el orden de los nombres. */
export function slideFamilies(catalog: Pick<FurnitureCatalog, 'hardware'>): string[] {
  const out: string[] = [];
  for (const s of slidesOf(catalog)) if (!out.includes(s.family as string)) out.push(s.family as string);
  return out;
}

/**
 * La corredera más larga de la familia que entre en el fondo interior: `largo ≤ fondo − 0,01`.
 * A igual largo gana la de menor nombre. null si ninguna entra.
 */
export function slideForDepth(
  catalog: Pick<FurnitureCatalog, 'hardware'>,
  family: string,
  interiorDepthM: number,
): HardwareRef | null {
  const max = interiorDepthM - SLIDE_DEPTH_MARGIN_M + 1e-9;
  let best: HardwareRef | null = null;
  for (const s of slidesOf(catalog)) {
    if (s.family !== family || (s.lengthM as number) > max) continue;
    if (best === null || (s.lengthM as number) > (best.lengthM as number)) best = s;
  }
  return best;
}

/** Primer herraje del tipo, por nombre (el valor por defecto del mueble), o null. */
function firstOfKind(catalog: Pick<FurnitureCatalog, 'hardware'>, kind: HardwareKind) {
  return catalog.hardware.filter((h) => h.kind === kind).sort(byName)[0] ?? null;
}

/**
 * Herrajes del mueble completos y válidos. Una clave ausente toma el valor por defecto del
 * catálogo (la primera bisagra, la familia de la primera corredera, la primera manija; null si no
 * hay). Un `null` explícito se conserva (sin bisagra, sin correderas, sin manija). Un id que no
 * está en el catálogo o es de otro tipo, o una familia que ninguna corredera tiene, pasa a null.
 * Con el catálogo de herrajes vacío no se puede validar: se conserva lo que haya. Idempotente.
 */
export function normalizeHardwareConfig(
  raw: unknown,
  catalog: Pick<FurnitureCatalog, 'hardware'>,
): HardwareConfig {
  const src = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const unvalidated = catalog.hardware.length === 0;
  const families = slideFamilies(catalog);

  const pickId = (key: 'hingeId' | 'handleId', kind: HardwareKind): string | null => {
    const v = src[key];
    if (v === undefined) return firstOfKind(catalog, kind)?.id ?? null;
    if (typeof v !== 'string' || v === '') return null;
    if (unvalidated) return v;
    return catalog.hardware.some((h) => h.id === v && h.kind === kind) ? v : null;
  };

  let slideFamily: string | null;
  const f = src.slideFamily;
  if (f === undefined) slideFamily = families[0] ?? null;
  else if (typeof f !== 'string' || f === '') slideFamily = null;
  else slideFamily = unvalidated || families.includes(f) ? f : null;

  return {
    hingeId: pickId('hingeId', 'hinge'),
    slideFamily,
    handleId: pickId('handleId', 'handle'),
  };
}
