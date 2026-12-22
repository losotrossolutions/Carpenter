import { buildCutList, type CutPiece } from './cutList';
import { sortedPieceGroups } from './cutListGroup';
import { getFurnitureTemplate } from './templates';
import type { FurnitureCatalog, FurnitureModule } from './types';

/** Ajustes del plan de corte (m): espesor de la sierra y refilado de cada borde de la placa. */
export type CutLayoutSettings = { sawKerfM: number; boardTrimM: number };

export const DEFAULT_CUT_LAYOUT_SETTINGS: CutLayoutSettings = { sawKerfM: 0.004, boardTrimM: 0.01 };

/** Límites de los ajustes (m): los usan la normalización, el DTO y la UI. */
export const CUT_LAYOUT_LIMITS = {
  sawKerfM: { min: 0, max: 0.01 },
  boardTrimM: { min: 0, max: 0.05 },
};

/** Tolerancia (m) de todas las comparaciones: un encaje exacto entra. */
export const EPS = 1e-9;

/** Lado mínimo (m) de un sobrante para informarlo como útil. */
export const MIN_REMNANT_SIDE_M = 0.15;

/** Pieza a colocar. `lengthM` y `widthM` son las medidas de CORTE. */
export type LayoutPiece = {
  /** `${moduleId}:${panelId}` */
  ref: string;
  lengthM: number;
  widthM: number;
  grain: 'length' | 'width' | null;
};

export type SheetSpec = { lengthM: number; widthM: number };

export type Placement = {
  ref: string;
  /**
   * Esquina inferior izquierda en la placa (m), con el origen en la esquina de la placa
   * (el refilado queda dentro: x ≥ boardTrimM).
   */
  x: number;
  y: number;
  /** Medidas ocupadas en X e Y. */
  sizeX: number;
  sizeY: number;
  /** true si el `lengthM` de la pieza quedó en Y. */
  rotated: boolean;
};

export type Remnant = { x: number; y: number; sizeX: number; sizeY: number };

export type Sheet = {
  /** 1, 2, … */
  index: number;
  placements: Placement[];
  /** Suma del área de las piezas. */
  usedAreaM2: number;
  /** Rectángulos libres con los dos lados ≥ `MIN_REMNANT_SIDE_M`. */
  remnants: Remnant[];
};

export type UnplacedPiece = { ref: string; reason: 'too-large' | 'grain' };

export type SheetLayoutEngine = (
  pieces: readonly LayoutPiece[],
  sheet: SheetSpec,
  settings: CutLayoutSettings,
) => { sheets: Sheet[]; unplaced: UnplacedPiece[] };

type Orientation = { sizeX: number; sizeY: number; rotated: boolean };

/** Las dos orientaciones de la pieza (una si es cuadrada), sin girar primero. */
function allOrientations(p: LayoutPiece): Orientation[] {
  const base: Orientation = { sizeX: p.lengthM, sizeY: p.widthM, rotated: false };
  if (Math.abs(p.lengthM - p.widthM) <= EPS) return [base];
  return [base, { sizeX: p.widthM, sizeY: p.lengthM, rotated: true }];
}

/**
 * Orientaciones permitidas por la veta (que corre a lo largo de X): con `length`, `lengthM` en X;
 * con `width`, `widthM` en X; sin veta, las dos.
 */
function allowedOrientations(p: LayoutPiece): Orientation[] {
  const all = allOrientations(p);
  if (p.grain === 'length') return [all[0]];
  if (p.grain === 'width') return [all[all.length - 1]];
  return all;
}

/** Comparación con tolerancia: -1, 0 o 1. */
function cmp(a: number, b: number): number {
  if (Math.abs(a - b) <= EPS) return 0;
  return a < b ? -1 : 1;
}

/** Orden total por texto, sin depender de la configuración regional. */
function cmpText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

type OpenSheet = { index: number; placements: Placement[]; free: Remnant[] };

type Candidate = {
  sheet: OpenSheet;
  freeIndex: number;
  orientation: Orientation;
  short: number;
  long: number;
};

/** Mejor candidato por «best short side fit» con los desempates de la especificación. */
function isBetter(a: Candidate, b: Candidate | null): boolean {
  if (b === null) return true;
  const fa = a.sheet.free[a.freeIndex];
  const fb = b.sheet.free[b.freeIndex];
  return (
    (cmp(a.short, b.short) ||
      cmp(a.long, b.long) ||
      a.sheet.index - b.sheet.index ||
      cmp(fa.y, fb.y) ||
      cmp(fa.x, fb.x) ||
      Number(a.orientation.rotated) - Number(b.orientation.rotated)) < 0
  );
}

function findBest(
  sheets: readonly OpenSheet[],
  orientations: readonly Orientation[],
): Candidate | null {
  let best: Candidate | null = null;
  for (const sheet of sheets) {
    sheet.free.forEach((free, freeIndex) => {
      for (const orientation of orientations) {
        const lx = free.sizeX - orientation.sizeX;
        const ly = free.sizeY - orientation.sizeY;
        if (lx < -EPS || ly < -EPS) continue;
        const candidate: Candidate = {
          sheet,
          freeIndex,
          orientation,
          short: Math.min(lx, ly),
          long: Math.max(lx, ly),
        };
        if (isBetter(candidate, best)) best = candidate;
      }
    });
  }
  return best;
}

/**
 * Coloca la pieza en la esquina inferior izquierda del libre y lo parte en dos con un corte de
 * guillotina (la sierra queda entre la pieza y cada libre). Devuelve los libres nuevos.
 */
function splitFree(free: Remnant, o: Orientation, kerf: number): Remnant[] {
  const dx = free.sizeX - o.sizeX - kerf;
  const dy = free.sizeY - o.sizeY - kerf;
  const rightX = free.x + o.sizeX + kerf;
  const topY = free.y + o.sizeY + kerf;
  const out: Remnant[] = [];
  // Si la pieza toca el borde en un eje (sobrante ≤ 0 contando la sierra), ahí no hay libre.
  const hasRight = dx > EPS;
  const hasTop = dy > EPS;
  if (dx < dy) {
    // Corte horizontal: arriba, ancho completo; a la derecha, la altura de la pieza.
    if (hasTop) out.push({ x: free.x, y: topY, sizeX: free.sizeX, sizeY: dy });
    if (hasRight) out.push({ x: rightX, y: free.y, sizeX: dx, sizeY: o.sizeY });
  } else {
    // Corte vertical: a la derecha, altura completa; arriba, el ancho de la pieza.
    if (hasRight) out.push({ x: rightX, y: free.y, sizeX: dx, sizeY: free.sizeY });
    if (hasTop) out.push({ x: free.x, y: topY, sizeX: o.sizeX, sizeY: dy });
  }
  return out;
}

/**
 * Motor de cortes de guillotina: rectángulos libres partidos en dos, «best short side fit»,
 * varias placas por material y veta a lo largo de X. Determinista: orden total al ordenar y al
 * desempatar.
 */
export const guillotineLayout: SheetLayoutEngine = (pieces, sheet, settings) => {
  const { sawKerfM: kerf, boardTrimM: trim } = settings;
  const usableX = sheet.lengthM - 2 * trim;
  const usableY = sheet.widthM - 2 * trim;
  const fits = (o: Orientation) => o.sizeX <= usableX + EPS && o.sizeY <= usableY + EPS;

  const unplaced: UnplacedPiece[] = [];
  const toPlace: { piece: LayoutPiece; orientations: Orientation[] }[] = [];
  for (const piece of pieces) {
    const orientations = allowedOrientations(piece);
    if (orientations.some(fits)) {
      toPlace.push({ piece, orientations: orientations.filter(fits) });
    } else {
      unplaced.push({
        ref: piece.ref,
        reason: allOrientations(piece).some(fits) ? 'grain' : 'too-large',
      });
    }
  }
  unplaced.sort((a, b) => cmpText(a.ref, b.ref));

  toPlace.sort(
    (a, b) =>
      Math.max(b.piece.lengthM, b.piece.widthM) - Math.max(a.piece.lengthM, a.piece.widthM) ||
      Math.min(b.piece.lengthM, b.piece.widthM) - Math.min(a.piece.lengthM, a.piece.widthM) ||
      cmpText(a.piece.ref, b.piece.ref),
  );

  const open: OpenSheet[] = [];
  for (const { piece, orientations } of toPlace) {
    let best = findBest(open, orientations);
    if (!best) {
      const fresh: OpenSheet = {
        index: open.length + 1,
        placements: [],
        free: [{ x: trim, y: trim, sizeX: usableX, sizeY: usableY }],
      };
      open.push(fresh);
      best = findBest([fresh], orientations);
      if (!best) continue; // No pasa: ya se verificó que entra en el área útil.
    }
    const { sheet: target, freeIndex, orientation } = best;
    const free = target.free[freeIndex];
    target.placements.push({
      ref: piece.ref,
      x: free.x,
      y: free.y,
      sizeX: orientation.sizeX,
      sizeY: orientation.sizeY,
      rotated: orientation.rotated,
    });
    target.free.splice(freeIndex, 1, ...splitFree(free, orientation, kerf));
  }

  const sheets: Sheet[] = open.map((s) => ({
    index: s.index,
    placements: s.placements,
    usedAreaM2: s.placements.reduce((sum, p) => sum + p.sizeX * p.sizeY, 0),
    remnants: s.free
      .filter(
        (f) => f.sizeX >= MIN_REMNANT_SIDE_M - EPS && f.sizeY >= MIN_REMNANT_SIDE_M - EPS,
      )
      .map((f) => ({ ...f })),
  }));
  return { sheets, unplaced };
};

export type CutLayoutGroup = {
  materialId: string;
  thicknessM: number;
  sheet: SheetSpec;
  hasGrain: boolean;
  sheets: Sheet[];
  unplaced: UnplacedPiece[];
  /** Número de cada pieza (por `ref`) en el plano, 1..n dentro del grupo, en el orden de `groupCutList`. */
  pieceNumbers: Record<string, number>;
  /** Suma de las piezas colocadas. */
  piecesAreaM2: number;
  /** Placas × largo × ancho (placa entera, con refilado). */
  sheetsAreaM2: number;
  /** `piecesAreaM2` / `sheetsAreaM2` × 100; 0 si no hay placas. */
  yieldPct: number;
  /** Placas enteras × área × precio por m², sin redondear (se redondea al mostrar). */
  sheetsCost: number;
};

export type CutLayout = { settings: CutLayoutSettings; groups: CutLayoutGroup[] };

/** Referencia estable de una pieza: `${moduleId}:${panelId}`. */
export function cutPieceRef(p: Pick<CutPiece, 'moduleId' | 'panelId'>): string {
  return `${p.moduleId}:${p.panelId}`;
}

/**
 * Plan de corte del proyecto: el despiece de cada mueble (sin `compartmentHit`) agrupado por
 * material y repartido en placas con `engine`. Los grupos van ordenados por nombre de material;
 * las piezas cuyo material no está en el catálogo no se incluyen (no hay medida de placa).
 */
export function buildCutLayout(
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
  settings: CutLayoutSettings,
  engine: SheetLayoutEngine = guillotineLayout,
): CutLayout {
  const byMaterial = new Map<string, CutPiece[]>();
  for (const mod of modules) {
    for (const p of buildCutList(mod, catalog)) {
      const list = byMaterial.get(p.materialId);
      if (list) list.push(p);
      else byMaterial.set(p.materialId, [p]);
    }
  }

  const groups: CutLayoutGroup[] = [];
  const boards = [...catalog.boards].sort(
    (a, b) => a.name.localeCompare(b.name, 'es') || cmpText(a.id, b.id),
  );
  for (const board of boards) {
    const pieces = byMaterial.get(board.id);
    if (!pieces || pieces.length === 0) continue;
    const sheet: SheetSpec = { lengthM: board.boardLengthM, widthM: board.boardWidthM };
    const layoutPieces: LayoutPiece[] = pieces.map((p) => ({
      ref: cutPieceRef(p),
      lengthM: p.lengthM,
      widthM: p.widthM,
      grain: p.grain,
    }));
    const { sheets, unplaced } = engine(layoutPieces, sheet, settings);

    const pieceNumbers: Record<string, number> = {};
    let n = 0;
    for (const group of sortedPieceGroups(pieces, catalog)) {
      const refs = group.map(cutPieceRef).sort(cmpText);
      for (const ref of refs) pieceNumbers[ref] = ++n;
    }

    const piecesAreaM2 = sheets.reduce((s, sh) => s + sh.usedAreaM2, 0);
    const sheetsAreaM2 = sheets.length * sheet.lengthM * sheet.widthM;
    groups.push({
      materialId: board.id,
      thicknessM: board.thickness,
      sheet,
      hasGrain: board.hasGrain,
      sheets,
      unplaced,
      pieceNumbers,
      piecesAreaM2,
      sheetsAreaM2,
      yieldPct: sheetsAreaM2 > 0 ? (piecesAreaM2 / sheetsAreaM2) * 100 : 0,
      sheetsCost: sheetsAreaM2 * board.pricePerM2,
    });
  }
  return { settings: { ...settings }, groups };
}

/** Datos de una pieza para rotularla en el plano (la API los agrega a cada grupo). */
export type CutLayoutPieceInfo = {
  moduleId: string;
  moduleName: string;
  panelId: string;
  label: string;
  lengthM: number;
  widthM: number;
  thicknessM: number;
  grain: 'length' | 'width' | null;
};

/**
 * Nombre legible de cada mueble por id: el propio si lo tiene; si no, el de su plantilla
 * (el mismo que muestra el editor), numerado en orden cuando hay varios sin nombre del mismo tipo.
 */
export function furnitureDisplayNames(
  modules: readonly FurnitureModule[],
): Record<string, string> {
  const unnamedByType = new Map<string, number>();
  for (const mod of modules) {
    if (!mod.name?.trim()) unnamedByType.set(mod.type, (unnamedByType.get(mod.type) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  const out: Record<string, string> = {};
  for (const mod of modules) {
    const own = mod.name?.trim();
    if (own) {
      out[mod.id] = own;
      continue;
    }
    const base = getFurnitureTemplate(mod.type).name;
    const n = (seen.get(mod.type) ?? 0) + 1;
    seen.set(mod.type, n);
    out[mod.id] = unnamedByType.get(mod.type)! > 1 ? `${base} ${n}` : base;
  }
  return out;
}

/** Todas las piezas de todos los muebles por `ref`, con medidas de corte. */
export function cutLayoutPieces(
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
): Record<string, CutLayoutPieceInfo> {
  const out: Record<string, CutLayoutPieceInfo> = {};
  const names = furnitureDisplayNames(modules);
  for (const mod of modules) {
    for (const p of buildCutList(mod, catalog)) {
      out[cutPieceRef(p)] = {
        moduleId: p.moduleId,
        moduleName: names[mod.id],
        panelId: p.panelId,
        label: p.label,
        lengthM: p.lengthM,
        widthM: p.widthM,
        thicknessM: p.thicknessM,
        grain: p.grain,
      };
    }
  }
  return out;
}
