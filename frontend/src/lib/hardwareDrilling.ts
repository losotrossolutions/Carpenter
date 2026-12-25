import { CATALOG_LIMITS, DRILLING_FIELD_LIMITS } from '@core/catalogLimits';
import {
  DEFAULT_HINGE_DRILLING,
  DEFAULT_SLIDE_DRILLING,
  slideHolesFromFrontM,
} from '@core/machining';
import type { HingeDrilling, SlideDrilling } from '@core/types';
import { DRILLING_LABELS, parseMm, type FieldParse } from '@/lib/catalogEditor';
import { formatSettingMm, mmToM, mToMm } from '@/lib/cutLayoutSettings';

export type DrillingKind = 'hinge' | 'slide';

/** Lo escrito en el diálogo, en mm; vacío = por defecto. */
export type DrillingDraft = Record<string, string>;

export type DrillingField = {
  key: string;
  label: string;
  /** Texto de ayuda con el valor del motor. */
  hint: string;
};

export type DrillingResult =
  | { ok: true; drilling: HingeDrilling | SlideDrilling | null }
  | { ok: false; errors: Record<string, string> };

const HOLES = 'holesFromFrontM';

/** Lista de agujeros en mm: separada por coma y espacio, con los decimales con punto. */
function formatHolesList(holes: readonly number[]): string {
  return holes.map((m) => String(mToMm(m))).join(', ');
}

/** Campos del diálogo para un tipo; `lengthM` es el largo de la corredera. */
export function drillingFields(kind: DrillingKind, lengthM: number | null): DrillingField[] {
  const defaults: Record<string, number | number[] | null> =
    kind === 'hinge' ? DEFAULT_HINGE_DRILLING : DEFAULT_SLIDE_DRILLING;
  return Object.entries(DRILLING_LABELS[kind]).map(([key, label]) => {
    const value = defaults[key];
    if (typeof value === 'number') {
      return { key, label, hint: `Por defecto: ${formatSettingMm(value)}` };
    }
    const system32 = lengthM === null ? [] : slideHolesFromFrontM(lengthM);
    const list = system32.length > 0 ? ` (${formatHolesList(system32)})` : '';
    const format = 'Separados por coma y espacio, decimales con punto (37.5, 229).';
    return { key, label, hint: `${format} Por defecto: sistema 32${list}` };
  });
}

/** Lo cargado en el herraje como texto; lo que no carga queda vacío. */
export function draftFromDrilling(
  kind: DrillingKind,
  drilling: HingeDrilling | SlideDrilling | null,
): DrillingDraft {
  const stored = (drilling ?? {}) as Record<string, number | number[] | null | undefined>;
  return Object.fromEntries(
    Object.keys(DRILLING_LABELS[kind]).map((key) => {
      const value = stored[key];
      if (value === null || value === undefined) return [key, ''];
      return [key, Array.isArray(value) ? formatHolesList(value) : formatSettingMm(value)];
    }),
  );
}

/**
 * Agujeros en mm separados por coma y espacio (así "37,50" no se lee como dos): hasta `maxHoles`,
 * crecientes, mayores que 0 y menores que el largo de la corredera. Devuelve metros.
 */
export function parseHolesList(text: string, lengthM: number | null): FieldParse<number[]> {
  const parts = text.trim().split(/\s*,\s+/);
  if (!parts.every((p) => /^\d+(\.\d+)?$/.test(p))) {
    const error =
      'Separá los milímetros con coma y espacio; los decimales van con punto, p. ej. 37.5, 229.';
    return { ok: false, error };
  }
  const holes = parts.map((p) => mmToM(Number(p)));
  const { maxHoles } = CATALOG_LIMITS.drilling;
  if (holes.length > maxHoles) return { ok: false, error: `Hasta ${maxHoles} agujeros.` };
  if (holes.some((hole, i) => hole <= (i > 0 ? holes[i - 1] : 0))) {
    return { ok: false, error: 'Deben ser mayores que 0 y crecientes.' };
  }
  const max = lengthM ?? CATALOG_LIMITS.slideLengthM.max;
  if (holes.some((hole) => hole >= max)) {
    const length = formatSettingMm(max);
    return { ok: false, error: `Deben ser menores que el largo de la corredera (${length} mm).` };
  }
  return { ok: true, value: holes };
}

/** Valida el diálogo. Solo viajan los campos escritos; todo vacío es null (valores del motor). */
export function parseDrillingDraft(
  kind: DrillingKind,
  draft: DrillingDraft,
  lengthM: number | null,
): DrillingResult {
  const limits: Record<string, keyof typeof CATALOG_LIMITS.drilling> = DRILLING_FIELD_LIMITS[kind];
  const values: Record<string, number | number[]> = {};
  const errors: Record<string, string> = {};
  for (const key of Object.keys(DRILLING_LABELS[kind])) {
    const text = (draft[key] ?? '').trim();
    if (text === '') continue;
    const limit = limits[key] as 'diameterM' | 'depthM' | 'distanceM';
    // Los agujeros no usan el tope de distancias: los acota el largo de la corredera.
    const parsed: FieldParse<number | number[]> =
      key === HOLES ? parseHolesList(text, lengthM) : parseMm(text, CATALOG_LIMITS.drilling[limit]);
    if (parsed.ok) values[key] = parsed.value;
    else errors[key] = parsed.error;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const drilling = Object.keys(values).length > 0 ? (values as HingeDrilling | SlideDrilling) : null;
  return { ok: true, drilling };
}
