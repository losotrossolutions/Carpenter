import { buildCutList } from './cutList';
import { cutPieceRef, furnitureDisplayNames, type CutLayout, type Sheet } from './cutLayout';
import type { EdgeSide, FurnitureCatalog, FurnitureModule } from './types';

/** Canto de un lado de la etiqueta; null = sin canto. */
export type LabelEdge = { id: string; name: string; thicknessM: number } | null;

export type PieceLabel = {
  /** `${grupo}-${número}`, p. ej. "2-7". */
  code: string;
  /** Posición del material en el plan de corte, desde 1. */
  groupIndex: number;
  /** El de `CutLayoutGroup.pieceNumbers`. */
  pieceNumber: number;
  ref: string;
  materialId: string;
  materialName: string;
  thicknessM: number;
  /** Placa del plan donde está la pieza (1, 2…); null si no entra en ninguna. */
  sheetIndex: number | null;
  /** Placas de su material. */
  sheetCount: number;
  /** De dónde sale esa placa; null si la pieza no tiene. */
  sheetKind: Sheet['source']['kind'] | null;
  moduleId: string;
  moduleName: string;
  panelId: string;
  label: string;
  /** Medida de corte y medida final, como en `CutPiece`. */
  lengthM: number;
  widthM: number;
  finishedLengthM: number;
  finishedWidthM: number;
  edges: Record<EdgeSide, LabelEdge>;
  grain: 'length' | 'width' | null;
  notes: string[];
};

/** Una etiqueta por pieza del plan, en orden de grupo, placa (las sin placa al final) y número. */
export function buildPieceLabels(
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
  layout: CutLayout,
): PieceLabel[] {
  const names = furnitureDisplayNames(modules);
  const pieces = new Map(
    modules.flatMap((m) => buildCutList(m, catalog)).map((p) => [cutPieceRef(p), p]),
  );
  const labelEdge = (id: string | null): LabelEdge => {
    if (id === null) return null;
    const ref = catalog.edges.find((e) => e.id === id);
    // Un canto del despiece nunca se pierde, aunque no esté en el catálogo.
    return ref
      ? { id, name: ref.name, thicknessM: ref.thickness }
      : { id, name: id, thicknessM: 0 };
  };

  return layout.groups.flatMap((group, i) => {
    const sheetByRef = new Map<string, Sheet>();
    for (const sheet of group.sheets) {
      for (const p of sheet.placements) sheetByRef.set(p.ref, sheet);
    }
    const materialName =
      catalog.boards.find((b) => b.id === group.materialId)?.name ?? group.materialId;

    const labels: PieceLabel[] = [];
    for (const [ref, pieceNumber] of Object.entries(group.pieceNumbers)) {
      const p = pieces.get(ref);
      if (!p) continue;
      labels.push({
        code: `${i + 1}-${pieceNumber}`,
        groupIndex: i + 1,
        pieceNumber,
        ref,
        materialId: group.materialId,
        materialName,
        thicknessM: p.thicknessM,
        sheetIndex: sheetByRef.get(ref)?.index ?? null,
        sheetCount: group.sheets.length,
        sheetKind: sheetByRef.get(ref)?.source.kind ?? null,
        moduleId: p.moduleId,
        moduleName: names[p.moduleId],
        panelId: p.panelId,
        label: p.label,
        lengthM: p.lengthM,
        widthM: p.widthM,
        finishedLengthM: p.finishedLengthM,
        finishedWidthM: p.finishedWidthM,
        edges: {
          L1: labelEdge(p.edges.L1),
          L2: labelEdge(p.edges.L2),
          A1: labelEdge(p.edges.A1),
          A2: labelEdge(p.edges.A2),
        },
        grain: p.grain,
        notes: p.notes ?? [],
      });
    }
    return labels.sort(
      (a, b) =>
        (a.sheetIndex ?? Number.MAX_SAFE_INTEGER) - (b.sheetIndex ?? Number.MAX_SAFE_INTEGER) ||
        a.pieceNumber - b.pieceNumber,
    );
  });
}

export type LabelFormatId = 'a4-3x8' | 'roll-100x50';

/** Medidas (mm) de cada formato de etiqueta y de su página. */
export const LABEL_FORMATS: Record<
  LabelFormatId,
  {
    name: string;
    columns: number;
    rows: number;
    widthMm: number;
    heightMm: number;
    pageWidthMm: number;
    pageHeightMm: number;
    marginTopMm: number;
    marginLeftMm: number;
  }
> = {
  'a4-3x8': {
    name: 'A4 · 24 etiquetas 70 × 37 mm',
    columns: 3,
    rows: 8,
    widthMm: 70,
    heightMm: 37,
    pageWidthMm: 210,
    pageHeightMm: 297,
    marginTopMm: 0.5,
    marginLeftMm: 0,
  },
  'roll-100x50': {
    name: 'Rollo térmico 100 × 50 mm',
    columns: 1,
    rows: 1,
    widthMm: 100,
    heightMm: 50,
    pageWidthMm: 100,
    pageHeightMm: 50,
    marginTopMm: 0,
    marginLeftMm: 0,
  },
};

/**
 * Reparte las etiquetas en páginas. `startPosition` (1..columnas × filas) es la primera posición
 * libre de la primera hoja; las anteriores quedan en null. Se recorre por filas, de izquierda a
 * derecha y de arriba abajo. En el rollo se ignora.
 */
export function paginateLabels<T>(
  items: readonly T[],
  format: LabelFormatId,
  startPosition = 1,
): (T | null)[][] {
  if (items.length === 0) return [];
  const { columns, rows } = LABEL_FORMATS[format];
  const perPage = columns * rows;
  const valid = Number.isInteger(startPosition) && startPosition >= 1 && startPosition <= perPage;
  const cells: (T | null)[] = [...Array<null>(valid ? startPosition - 1 : 0).fill(null), ...items];
  const pages: (T | null)[][] = [];
  for (let i = 0; i < cells.length; i += perPage) pages.push(cells.slice(i, i + perPage));
  return pages;
}

/** Observaciones abreviadas para la etiqueta chica; lo que no se reconoce va completo. */
export function shortLabelNotes(notes: readonly string[]): string[] {
  return notes.map((note) => {
    const hinge = /^Perforación bisagra .*\(×(\d+)\), lado (izquierdo|derecho)$/.exec(note);
    if (hinge) return `Bisagras ×${hinge[1]} ${hinge[2] === 'izquierdo' ? 'izq.' : 'der.'}`;
    return note.startsWith('Ranura trasera ') ? 'Ranura trasera' : note;
  });
}
