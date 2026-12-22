import { edgeBandingMetersById, type CutPiece } from './cutList';
import { EDGE_SIDES, type EdgeSide, type FurnitureCatalog } from './types';

/** Fila del despiece agrupado: piezas con el mismo material, medidas, espesor, cantos y notas. */
export type CutListRow = {
  qty: number;
  /** Etiquetas distintas de las piezas agrupadas, en orden de aparición («Lateral I», «Lateral D»). */
  labels: string[];
  materialId: string;
  /** Medidas de corte (m). */
  lengthM: number;
  widthM: number;
  /** Medidas finales, con el canto ya puesto (m). */
  finishedLengthM: number;
  finishedWidthM: number;
  thicknessM: number;
  edges: Record<EdgeSide, string | null>;
  /** Observaciones distintas (ranuras). */
  notes: string[];
  /** Muebles de origen, sin repetir. */
  moduleIds: string[];
};

export type CutListSummary = {
  /** m² de corte (una cara) por material, ordenados por nombre. */
  materials: { materialId: string; materialName: string; areaM2: number; pieces: number }[];
  /** Metros de tapacanto (con EDGE_WASTE_PER_EDGE_M por canto), ordenados por nombre. */
  edges: { edgeBandingId: string; edgeBandingName: string; meters: number }[];
  totalAreaM2: number;
  totalEdgeMeters: number;
};

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

const compareEs = (a: string, b: string): number => a.localeCompare(b, 'es');

/** Clave de agrupación: todo lo que el taller necesita igual para cortar y enchapar en serie. */
function groupKey(p: CutPiece): string {
  return JSON.stringify([
    p.materialId,
    p.lengthM,
    p.widthM,
    p.finishedLengthM,
    p.finishedWidthM,
    p.thicknessM,
    p.grain,
    EDGE_SIDES.map((s) => p.edges[s]),
    p.notes ?? [],
  ]);
}

/**
 * Piezas agrupadas como las filas del despiece (misma clave) y en el mismo orden: material (por
 * nombre), largo, ancho y espesor descendentes; el desempate es determinista para que no dependa
 * del orden de entrada. Dentro de cada grupo, las piezas conservan el orden de entrada.
 */
export function sortedPieceGroups(
  pieces: readonly CutPiece[],
  catalog: FurnitureCatalog,
): CutPiece[][] {
  const groups = new Map<string, CutPiece[]>();
  for (const p of pieces) {
    const key = groupKey(p);
    const list = groups.get(key);
    if (list) list.push(p);
    else groups.set(key, [p]);
  }
  const names = new Map(catalog.boards.map((b) => [b.id, b.name]));
  const keyOf = new Map([...groups].map(([k, g]) => [g, k]));
  return [...groups.values()].sort((ga, gb) => {
    const a = ga[0];
    const b = gb[0];
    const na = names.get(a.materialId);
    const nb = names.get(b.materialId);
    if (na !== undefined && nb === undefined) return -1;
    if (na === undefined && nb !== undefined) return 1;
    return (
      (na !== undefined && nb !== undefined ? compareEs(na, nb) : 0) ||
      compareEs(a.materialId, b.materialId) ||
      b.lengthM - a.lengthM ||
      b.widthM - a.widthM ||
      b.thicknessM - a.thicknessM ||
      compareEs(a.label, b.label) ||
      compareEs(keyOf.get(ga) ?? '', keyOf.get(gb) ?? '')
    );
  });
}

/**
 * Agrupa el despiece en filas con cantidad. El rol de la pieza no cuenta: un lateral y un tabique
 * con los mismos datos van juntos. El orden es el de `sortedPieceGroups`.
 */
export function groupCutList(pieces: readonly CutPiece[], catalog: FurnitureCatalog): CutListRow[] {
  return sortedPieceGroups(pieces, catalog).map((group) => {
    const p = group[0];
    const row: CutListRow = {
      qty: 0,
      labels: [],
      materialId: p.materialId,
      lengthM: p.lengthM,
      widthM: p.widthM,
      finishedLengthM: p.finishedLengthM,
      finishedWidthM: p.finishedWidthM,
      thicknessM: p.thicknessM,
      edges: { ...p.edges },
      notes: [...(p.notes ?? [])],
      moduleIds: [],
    };
    for (const q of group) {
      row.qty += 1;
      if (!row.labels.includes(q.label)) row.labels.push(q.label);
      if (!row.moduleIds.includes(q.moduleId)) row.moduleIds.push(q.moduleId);
    }
    return row;
  });
}

/** Totales del despiece: m² de corte por material y metros de canto por tapacanto. */
export function cutListSummary(
  rows: readonly CutListRow[],
  catalog: FurnitureCatalog,
): CutListSummary {
  const boards = new Map<string, { areaM2: number; pieces: number }>();
  const edgeMeters = new Map<string, number>();
  for (const r of rows) {
    const b = boards.get(r.materialId) ?? { areaM2: 0, pieces: 0 };
    b.areaM2 += r.qty * r.lengthM * r.widthM;
    b.pieces += r.qty;
    boards.set(r.materialId, b);
    for (const [id, m] of Object.entries(edgeBandingMetersById(r))) {
      edgeMeters.set(id, (edgeMeters.get(id) ?? 0) + r.qty * m);
    }
  }

  const materials = [...boards].map(([materialId, b]) => ({
    materialId,
    materialName: catalog.boards.find((x) => x.id === materialId)?.name ?? '—',
    areaM2: round4(b.areaM2),
    pieces: b.pieces,
  }));
  const edges = [...edgeMeters].map(([edgeBandingId, m]) => ({
    edgeBandingId,
    edgeBandingName: catalog.edges.find((x) => x.id === edgeBandingId)?.name ?? '—',
    meters: round4(m),
  }));
  const byName = <T extends { materialName?: string; edgeBandingName?: string }>(a: T, b: T) =>
    compareEs(a.materialName ?? a.edgeBandingName ?? '', b.materialName ?? b.edgeBandingName ?? '');
  materials.sort(byName);
  edges.sort(byName);

  return {
    materials,
    edges,
    totalAreaM2: round4(materials.reduce((s, m) => s + m.areaM2, 0)),
    totalEdgeMeters: round4(edges.reduce((s, e) => s + e.meters, 0)),
  };
}
