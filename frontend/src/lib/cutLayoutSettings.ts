import { CUT_LAYOUT_LIMITS, type CutLayoutSettings } from '@core/cutLayout';

export type CutSettingKey = keyof CutLayoutSettings;

export type CutSettingParse = { ok: true; valueM: number } | { ok: false; error: string };

/** Metros a milímetros (sin ruido de coma flotante). */
export function mToMm(m: number): number {
  return Math.round(m * 1_000_000) / 1_000;
}

/** Milímetros a metros (sin ruido de coma flotante). */
export function mmToM(mm: number): number {
  return Math.round(mm * 1_000) / 1_000_000;
}

/** Límites del ajuste en milímetros. */
export function cutSettingLimitsMm(key: CutSettingKey): { min: number; max: number } {
  const { min, max } = CUT_LAYOUT_LIMITS[key];
  return { min: mToMm(min), max: mToMm(max) };
}

/** Texto de un valor en mm para el campo (coma decimal si hace falta). */
export function formatSettingMm(m: number): string {
  return String(mToMm(m)).replace('.', ',');
}

/** Valida el texto escrito (mm, admite coma decimal) y lo convierte a metros. */
export function parseCutSettingMm(key: CutSettingKey, text: string): CutSettingParse {
  const { min, max } = cutSettingLimitsMm(key);
  const clean = text.trim().replace(',', '.');
  const range = `Debe estar entre ${formatSettingMm(CUT_LAYOUT_LIMITS[key].min)} y ${formatSettingMm(CUT_LAYOUT_LIMITS[key].max)} mm.`;
  if (clean === '' || !/^\d+(\.\d+)?$/.test(clean)) {
    return { ok: false, error: `Ingresá un número en milímetros. ${range}` };
  }
  const mm = Number(clean);
  if (mm < min || mm > max) return { ok: false, error: range };
  return { ok: true, valueM: mmToM(mm) };
}

/** Mismo valor en metros, con tolerancia de 0,001 mm. */
export function sameSettingM(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-9;
}
