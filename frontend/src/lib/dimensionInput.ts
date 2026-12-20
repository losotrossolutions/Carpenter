import type { DimensionDisplayUnit } from '@/store/useAppStore';

/** Texto de un campo de medida (en `unit`) a metros; NaN si no es un número. */
export function parseDimensionInput(s: string, unit: DimensionDisplayUnit): number {
  const t = s.replace(',', '.').trim();
  if (t === '') return NaN;
  const n = Number(t);
  if (!Number.isFinite(n)) return NaN;
  return unit === 'mm' ? n / 1000 : n;
}

/** Metros a texto de campo; conserva 0,1 mm y quita el ruido de coma flotante. */
export function formatMetersForDisplay(m: number, unit: DimensionDisplayUnit): string {
  if (unit === 'mm') return String(Math.round(m * 1e4) / 10);
  return String(Math.round(m * 1e4) / 1e4);
}
