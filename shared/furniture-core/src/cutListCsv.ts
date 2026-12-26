import type { CutListRow } from './cutListGroup';
import type { FurnitureCatalog } from './types';

/** Encabezados del despiece, iguales en el CSV y en la página imprimible. */
export const CUT_LIST_COLUMNS: readonly string[] = [
  'Cant',
  'Pieza',
  'Material',
  'Espesor',
  'Largo',
  'Ancho',
  'Canto L1',
  'Canto L2',
  'Canto A1',
  'Canto A2',
  'Observaciones',
];

/** Cómo leer las medidas y los cantos. */
export const CUT_LIST_LEGEND = 'Largo = medida paralela al frente; L1 = frente, L2 = atrás';

/** Metros a milímetros con coma decimal: entero, o con un decimal si tiene décimas. */
export function formatMm(m: number): string {
  const tenths = Math.round(m * 1e4);
  if (tenths === 0) return '0';
  const text = (tenths / 10).toFixed(tenths % 10 === 0 ? 0 : 1);
  return text.replace('.', ',');
}

/** Celdas de una fila, en el orden de `CUT_LIST_COLUMNS`. */
export function cutListRowCells(row: CutListRow, catalog: FurnitureCatalog): string[] {
  const edgeName = (id: string | null): string =>
    id === null ? '' : (catalog.edges.find((e) => e.id === id)?.name ?? '—');
  return [
    String(row.qty),
    row.labels.join(', '),
    catalog.boards.find((b) => b.id === row.materialId)?.name ?? '—',
    formatMm(row.thicknessM),
    formatMm(row.lengthM),
    formatMm(row.widthM),
    edgeName(row.edges.L1),
    edgeName(row.edges.L2),
    edgeName(row.edges.A1),
    edgeName(row.edges.A2),
    row.notes.join(' / '),
  ];
}

/** Entrecomilla (RFC 4180) la celda que tenga `;`, comillas o saltos de línea. */
export function csvCell(text: string): string {
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Celda de texto del CSV: si empieza con `=`, `+`, `-`, `@`, tab o retorno de carro, Excel la
 * tomaría por una fórmula; un apóstrofo delante la deja como texto. Después se entrecomilla.
 */
export function csvText(text: string): string {
  return csvCell(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
}

/**
 * CSV del despiece para Excel en español: UTF-8 con BOM, separador `;`, saltos CRLF, coma decimal
 * y medidas en milímetros. La primera línea es la leyenda; la segunda, los encabezados.
 */
export function cutListToCsv(
  rows: readonly CutListRow[],
  catalog: FurnitureCatalog,
  options: { bom?: boolean } = {},
): string {
  // Cantidad y medidas (columnas 0, 3, 4 y 5) son numéricas: nunca llevan apóstrofo.
  const NUMERIC_COLUMNS = new Set([0, 3, 4, 5]);
  const lines = [
    csvText(CUT_LIST_LEGEND),
    CUT_LIST_COLUMNS.map(csvText).join(';'),
    ...rows.map((r) =>
      cutListRowCells(r, catalog)
        .map((cell, i) => (NUMERIC_COLUMNS.has(i) ? csvCell(cell) : csvText(cell)))
        .join(';'),
    ),
  ];
  return `${options.bom === false ? '' : '\uFEFF'}${lines.join('\r\n')}\r\n`;
}
