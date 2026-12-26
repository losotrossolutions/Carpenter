import { CATALOG_LIMITS } from '@core/catalogLimits';
import { MIN_REMNANT_SIDE_M } from '@core/cutLayout';
import { offcutSizeError } from '@core/stock';
import type { BoardMaterialRef } from '@core/types';
import {
  formatNumber,
  parseEsAr,
  parseOptionalText,
  type DraftResult,
  type FieldParse,
} from '@/lib/catalogEditor';
import { formatSettingMm, mmToM, mToMm } from '@/lib/cutLayoutSettings';
import type { Offcut, OffcutInput } from '@/services/types';

/** La placa de un tablero, lo que limita los lados de sus retazos. */
export type OffcutBoard = Pick<BoardMaterialRef, 'boardLengthM' | 'boardWidthM' | 'hasGrain'>;

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

function parseInteger(text: string, { min, max }: { min: number; max: number }): FieldParse<number> {
  const value = parseEsAr(text);
  if (value === null || !Number.isInteger(value) || value < min || value > max) {
    return fail(`Debe ser un entero entre ${formatNumber(min)} y ${formatNumber(max)}.`);
  }
  return { ok: true, value };
}

/** Placas enteras en stock. */
export function parseStockSheets(text: string): FieldParse<number> {
  return parseInteger(text, CATALOG_LIMITS.stockSheets);
}

/** Unidades o pares de un herraje en stock. */
export function parseStockQty(text: string): FieldParse<number> {
  return parseInteger(text, CATALOG_LIMITS.stockQty);
}

/** Metros de tapacanto en stock, con hasta 2 decimales. */
export function parseStockMeters(text: string): FieldParse<number> {
  const clean = text.trim();
  const value = parseEsAr(clean);
  const { min, max } = CATALOG_LIMITS.stockMeters;
  if (value === null || value < min || value > max) {
    return fail(`Debe estar entre ${formatNumber(min)} y ${formatNumber(max)} m.`);
  }
  if ((clean.split(',')[1]?.length ?? 0) > 2) return fail('Hasta 2 decimales.');
  return { ok: true, value };
}

/** El valor exacto: un descuento puede dejar más decimales (7,356) que los que se pueden cargar. */
export function formatStockMeters(meters: number): string {
  return meters.toLocaleString('es-AR', { maximumFractionDigits: 6 });
}

/** Lado de un retazo escrito en mm (admite también punto decimal), en metros y sin límites. */
function parseSide(text: string): FieldParse<number> {
  const clean = text.trim();
  const mm = parseEsAr(clean) ?? (/^\d+\.\d+$/.test(clean) ? Number(clean) : null);
  if (mm === null) return fail('Ingresá un número en milímetros.');
  return { ok: true, value: mmToM(mm) };
}

type OffcutSides = { lengthM: number; widthM: number };

/** Qué lado no entra en los límites de `offcutSizeError`, y por qué; null si los dos valen. */
function sideError(
  board: OffcutBoard,
  { lengthM, widthM }: OffcutSides,
): { side: keyof OffcutSides; error: string } | null {
  const error = offcutSizeError(board, lengthM, widthM);
  if (error === null) return null;
  if (error === 'too-small') {
    return {
      side: lengthM <= widthM ? 'lengthM' : 'widthM',
      error: `Cada lado tiene que medir al menos ${formatNumber(mToMm(MIN_REMNANT_SIDE_M))} mm.`,
    };
  }
  if (error === 'too-long') {
    return {
      side: 'lengthM',
      error: `El largo no puede pasar los ${formatSettingMm(board.boardLengthM)} mm de la placa.`,
    };
  }
  const maxWidth = board.hasGrain ? board.boardWidthM : board.boardLengthM;
  return {
    side: 'widthM',
    error: `El ancho no puede pasar los ${formatSettingMm(maxWidth)} mm de la placa.`,
  };
}

/** Celda de un lado: se valida junto con el otro, que queda como está. */
export function parseOffcutSide(
  text: string,
  side: keyof OffcutSides,
  current: OffcutSides,
  board: OffcutBoard,
): FieldParse<number> {
  const parsed = parseSide(text);
  if (!parsed.ok) return parsed;
  const problem = sideError(board, { ...current, [side]: parsed.value });
  return problem ? fail(problem.error) : parsed;
}

export function parseOffcutQty(text: string): FieldParse<number> {
  return parseInteger(text, CATALOG_LIMITS.offcut.qty);
}

/** Nota de un retazo: vacía es null. */
export function parseOffcutNote(text: string): FieldParse<string | null> {
  return parseOptionalText(text, CATALOG_LIMITS.offcut.note.max);
}

/** Campos escritos en la fila nueva de un retazo (medidas en mm). */
export type OffcutDraft = {
  lengthMm: string;
  widthMm: string;
  /** Vacía = 1. */
  qty: string;
  note: string;
};

/** Alta de un retazo. Obligatorios: largo y ancho. */
export function offcutPayload(
  draft: OffcutDraft,
  materialId: string,
  board: OffcutBoard,
): DraftResult<OffcutDraft, OffcutInput> {
  const errors: Partial<Record<keyof OffcutDraft, string>> = {};
  const length = parseSide(draft.lengthMm);
  const width = parseSide(draft.widthMm);
  const qty = draft.qty.trim() === '' ? null : parseOffcutQty(draft.qty);
  const note = parseOffcutNote(draft.note);
  if (!length.ok) errors.lengthMm = length.error;
  if (!width.ok) errors.widthMm = width.error;
  if (qty && !qty.ok) errors.qty = qty.error;
  if (!note.ok) errors.note = note.error;

  if (length.ok && width.ok) {
    const problem = sideError(board, { lengthM: length.value, widthM: width.value });
    if (problem) errors[problem.side === 'lengthM' ? 'lengthMm' : 'widthMm'] = problem.error;
  }

  if (!length.ok || !width.ok || !note.ok || Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    input: {
      materialId,
      lengthM: length.value,
      widthM: width.value,
      qty: qty?.ok ? qty.value : undefined,
      note: note.value,
    },
  };
}

/** Confirmación de borrado de un retazo. */
export function offcutDeleteText({ lengthM, widthM, qty }: Offcut): string {
  const size = `${formatSettingMm(lengthM)} × ${formatSettingMm(widthM)} mm`;
  return qty === 1
    ? `¿Borrar el retazo de ${size}?`
    : `¿Borrar los ${qty} retazos de ${size}?`;
}

/**
 * Confirmación de borrado de un tablero con los retazos que se borran con él; undefined (la de
 * siempre) si no tiene.
 */
export function boardDeleteText(
  name: string,
  materialId: string,
  offcuts: Offcut[],
): string | undefined {
  const count = offcuts
    .filter((o) => o.materialId === materialId)
    .reduce((total, o) => total + o.qty, 0);
  if (count === 0) return undefined;
  const effect =
    count === 1
      ? 'También se borra 1 retazo del stock.'
      : `También se borran ${formatNumber(count)} retazos del stock.`;
  return `¿Borrar «${name}»? ${effect}`;
}
