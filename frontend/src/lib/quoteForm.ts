import { QUOTE_LIMITS } from '@core/clientQuote';
import type { LaborEstimate, LaborRates, QuoteExtra, QuoteSettings } from '@core/clientQuote';
import type { QuoteDrawingsSetting } from '@core/furnitureDrawing';

type Range = { min: number; max: number };

/** Tasas de IVA ofrecidas (fracción). */
export const VAT_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: '0 %' },
  { value: 0.105, label: '10,5 %' },
  { value: 0.21, label: '21 %' },
  { value: 0.27, label: '27 %' },
];

/** Dibujos del mueble ofrecidos para el presupuesto. */
export const DRAWINGS_OPTIONS: { value: QuoteDrawingsSetting; label: string }[] = [
  { value: 'none', label: 'Ninguno' },
  { value: 'elevation', label: 'Solo frente' },
  { value: 'both', label: 'Frente y perspectiva' },
];

/** Número con coma o punto decimal; null si no es válido o está fuera de rango. */
export function parseNumber(text: string, range?: Range): number | null {
  const t = text.trim().replace(',', '.');
  if (t === '' || !/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  if (range && (n < range.min || n > range.max)) return null;
  return n;
}

/** Porcentaje escrito ("10,5") a fracción (0.105); null si no es válido o fuera de rango. */
export function parsePercent(text: string, range: Range): number | null {
  const n = parseNumber(text);
  if (n === null) return null;
  const fraction = Math.round(n * 1e6) / 1e8;
  if (fraction < range.min || fraction > range.max) return null;
  return fraction;
}

/** Fracción (0.105 o "0.105") a texto de porcentaje con coma ("10,5"). */
export function formatPercent(fraction: number | string): string {
  const pct = Math.round(Number(fraction) * 1e8) / 1e6;
  return String(pct).replace('.', ',');
}

/** Número a texto con coma decimal. */
export function formatNumber(value: number | string): string {
  return String(Number(value)).replace('.', ',');
}

/** Extra del formulario con el importe como texto: puede estar incompleto. */
export type ExtraDraft = { id: string; description: string; amountText: string };

/** Extra nuevo vacío (incompleto hasta que tenga descripción e importe). */
export function newExtra(): ExtraDraft {
  return { id: crypto.randomUUID(), description: '', amountText: '' };
}

export function extraToDraft(e: QuoteExtra): ExtraDraft {
  return { id: e.id, description: e.description, amountText: formatNumber(e.amount) };
}

/** El extra válido, o null si la descripción está vacía o el importe no es válido. */
export function draftToExtra(d: ExtraDraft): QuoteExtra | null {
  const description = d.description.trim();
  const amount = parseNumber(d.amountText, QUOTE_LIMITS.extraAmount);
  if (description.length < QUOTE_LIMITS.extraDescription.min) return null;
  if (description.length > QUOTE_LIMITS.extraDescription.max) return null;
  if (amount === null) return null;
  return { id: d.id, description, amount };
}

/** Ajustes para guardar y para la vista previa: sin los extras incompletos. */
export function quoteSettingsForSave(
  settings: QuoteSettings | null | undefined,
  drafts: readonly ExtraDraft[],
): QuoteSettings {
  const extras = drafts
    .map(draftToExtra)
    .filter((e): e is QuoteExtra => e !== null)
    .slice(0, QUOTE_LIMITS.extras.max);
  return { ...(settings ?? {}), extras };
}

type OverridableKey = 'marginPct' | 'discountPct' | 'vatRate' | 'laborRatePerHour' | 'drawings';

/** true si el ajuste no está fijado en el proyecto y toma el valor del taller. */
export function isInherited(settings: QuoteSettings | null | undefined, key: OverridableKey): boolean {
  return settings?.[key] == null;
}

/** Texto del desglose de la estimación de minutos de un mueble. */
export function laborBreakdownText(l: LaborEstimate, rates: LaborRates): string {
  const m = (n: number) => formatNumber(Math.round(n * 100) / 100);
  return [
    `${l.pieces} piezas × ${m(rates.minutesPerPiece)} min = ${m(l.pieces * rates.minutesPerPiece)} min`,
    `${m(l.edgeMeters)} m de canto × ${m(rates.minutesPerEdgeMeter)} min = ${m(l.edgeMeters * rates.minutesPerEdgeMeter)} min`,
    `${l.hardwareUnits} herrajes × ${m(rates.minutesPerHardware)} min = ${m(l.hardwareUnits * rates.minutesPerHardware)} min`,
    `Total: ${m(l.minutes)} min`,
  ].join('\n');
}
