import type { CutLayoutGroup, CutLayoutStock, Sheet } from '@core/cutLayout';
import { liveStockFromRows, projectStock, type StockRows } from '@core/stock';
import { sizeMmText } from '@/lib/cutLayoutBudget';
import type { Project } from '@/services/types';

/** Stock con el que el editor arma el plan de corte del proyecto, el mismo que usa la API. */
export function projectCutStock(
  project: Pick<Project, 'useStock' | 'stockConsumption'> | null,
  rows: StockRows,
): CutLayoutStock {
  return projectStock(
    project?.useStock ?? false,
    project?.stockConsumption ?? null,
    liveStockFromRows(rows),
  ).materials;
}

/** De dónde sale una placa del plan. */
export function sheetOriginText({ source, board }: Pick<Sheet, 'source' | 'board'>): string {
  if (source.kind === 'offcut') {
    return `Retazo ${sizeMmText(board.lengthM, board.widthM)} del stock`;
  }
  return source.kind === 'stockSheet' ? 'Placa del stock' : 'Placa nueva';
}

/** "1 nueva · 1 del stock · 3 retazos", sin las que no hay. */
export function sheetCountsText({
  newSheets,
  stockSheetsUsed,
  offcutsUsed,
}: Pick<CutLayoutGroup, 'newSheets' | 'stockSheetsUsed' | 'offcutsUsed'>): string {
  return [
    newSheets > 0 ? `${newSheets} ${newSheets === 1 ? 'nueva' : 'nuevas'}` : '',
    stockSheetsUsed > 0 ? `${stockSheetsUsed} del stock` : '',
    offcutsUsed > 0 ? `${offcutsUsed} ${offcutsUsed === 1 ? 'retazo' : 'retazos'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Refilado de una placa: los retazos ya están escuadrados y no se refilan. */
export function sheetTrimM({ source }: Pick<Sheet, 'source'>, boardTrimM: number): number {
  return source.kind === 'offcut' ? 0 : boardTrimM;
}
