import {
  EPS,
  MIN_REMNANT_SIDE_M,
  type CutLayoutSettings,
  type LayoutPiece,
  type MaterialStock,
  type Placement,
  type Sheet,
  type SheetSpec,
  type UnplacedPiece,
} from './cutLayout';

/** Separación (m) entre dos rectángulos en un eje: negativa si se montan. */
function gap(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(b0 - a1, a0 - b1);
}

/**
 * Comprueba los invariantes de un plan de una placa por material y devuelve las violaciones
 * (lista vacía = plan correcto), para usarlas en los tests:
 *
 * - cada pieza de la entrada aparece una sola vez, colocada o en `unplaced`, y no sobra ninguna;
 * - las medidas colocadas son las de la pieza, y las piezas con veta no están giradas;
 * - cada placa mide lo que dice su origen y no se usa más stock del que hay;
 * - todas quedan dentro del área útil de su tablero (sin tocar el refilado; los retazos no tienen);
 * - dos piezas de la misma placa distan al menos la sierra en X o en Y (y no se superponen);
 * - los sobrantes están dentro del área útil, miden ≥ 0,15 m y no pisan ninguna pieza;
 * - el motivo de cada pieza sin colocar es el correcto.
 */
export function cutLayoutViolations(
  pieces: readonly LayoutPiece[],
  sheet: SheetSpec,
  settings: CutLayoutSettings,
  layout: { sheets: readonly Sheet[]; unplaced: readonly UnplacedPiece[] },
  stock?: MaterialStock,
): string[] {
  const errors: string[] = [];
  const { sawKerfM: kerf, boardTrimM: trim } = settings;
  const byRef = new Map(pieces.map((p) => [p.ref, p]));

  // Cada pieza, una sola vez.
  const seen = new Map<string, number>();
  const count = (ref: string) => seen.set(ref, (seen.get(ref) ?? 0) + 1);
  for (const s of layout.sheets) for (const p of s.placements) count(p.ref);
  for (const u of layout.unplaced) count(u.ref);
  for (const p of pieces) {
    const n = seen.get(p.ref) ?? 0;
    if (n !== 1) errors.push(`${p.ref} aparece ${n} veces`);
  }
  for (const ref of seen.keys()) if (!byRef.has(ref)) errors.push(`${ref} no está en la entrada`);

  const close = (a: number, b: number) => Math.abs(a - b) <= 1e-6;

  // Unidades de cada tablero del stock que quedan sin usar.
  let freeSheets = stock?.sheets ?? 0;
  const freeOffcuts = new Map((stock?.offcuts ?? []).map((o) => [o.id, { ...o }]));

  for (const s of layout.sheets) {
    let board = sheet;
    if (s.source.kind === 'stockSheet') {
      if (freeSheets-- <= 0) errors.push(`placa ${s.index}: no quedan placas en el stock`);
    } else if (s.source.kind === 'offcut') {
      const offcut = freeOffcuts.get(s.source.offcutId);
      if (!offcut || offcut.qty-- <= 0) errors.push(`placa ${s.index}: no queda ese retazo`);
      if (offcut) board = offcut;
    }
    if (!close(s.board.lengthM, board.lengthM) || !close(s.board.widthM, board.widthM)) {
      errors.push(`placa ${s.index}: la medida del tablero no es la de su origen`);
    }
    const edge = s.source.kind === 'offcut' ? 0 : trim;
    const minX = edge;
    const minY = edge;
    const maxX = s.board.lengthM - edge;
    const maxY = s.board.widthM - edge;
    let used = 0;
    for (const p of s.placements) {
      const piece = byRef.get(p.ref);
      used += p.sizeX * p.sizeY;
      if (piece) {
        const sx = p.rotated ? piece.widthM : piece.lengthM;
        const sy = p.rotated ? piece.lengthM : piece.widthM;
        if (!close(p.sizeX, sx) || !close(p.sizeY, sy)) {
          errors.push(`${p.ref}: las medidas colocadas no son las de la pieza`);
        }
        if (piece.grain === 'length' && !close(p.sizeX, piece.lengthM)) {
          errors.push(`${p.ref}: girada contra su veta (length)`);
        }
        if (piece.grain === 'width' && !close(p.sizeX, piece.widthM)) {
          errors.push(`${p.ref}: girada contra su veta (width)`);
        }
      }
      if (
        p.x < minX - EPS ||
        p.y < minY - EPS ||
        p.x + p.sizeX > maxX + EPS ||
        p.y + p.sizeY > maxY + EPS
      ) {
        errors.push(`${p.ref}: fuera del área útil de la placa ${s.index}`);
      }
    }
    if (!close(used, s.usedAreaM2)) errors.push(`placa ${s.index}: usedAreaM2 no coincide`);

    for (let i = 0; i < s.placements.length; i++) {
      for (let j = i + 1; j < s.placements.length; j++) {
        const a: Placement = s.placements[i];
        const b: Placement = s.placements[j];
        const gx = gap(a.x, a.x + a.sizeX, b.x, b.x + b.sizeX);
        const gy = gap(a.y, a.y + a.sizeY, b.y, b.y + b.sizeY);
        if (Math.max(gx, gy) < kerf - EPS) {
          errors.push(`${a.ref} y ${b.ref}: se superponen o no dejan la sierra`);
        }
      }
    }

    for (const r of s.remnants) {
      const label = `sobrante (${r.x}, ${r.y}) de la placa ${s.index}`;
      if (r.sizeX < MIN_REMNANT_SIDE_M - EPS || r.sizeY < MIN_REMNANT_SIDE_M - EPS) {
        errors.push(`${label}: menor que ${MIN_REMNANT_SIDE_M} m`);
      }
      if (r.x < minX - EPS || r.y < minY - EPS || r.x + r.sizeX > maxX + EPS || r.y + r.sizeY > maxY + EPS) {
        errors.push(`${label}: fuera del área útil`);
      }
      for (const p of s.placements) {
        const gx = gap(r.x, r.x + r.sizeX, p.x, p.x + p.sizeX);
        const gy = gap(r.y, r.y + r.sizeY, p.y, p.y + p.sizeY);
        if (gx < -EPS && gy < -EPS) errors.push(`${label}: pisa a ${p.ref}`);
      }
    }
  }

  // Motivo correcto de cada pieza sin colocar.
  type Size = { x: number; y: number };
  const newBoard: Size = { x: sheet.lengthM - 2 * trim, y: sheet.widthM - 2 * trim };
  const stockSheetBoards: Size[] = (stock?.sheets ?? 0) > 0 ? [newBoard] : [];
  const stockBoards = [
    ...stockSheetBoards,
    ...(stock?.offcuts ?? []).map((o) => ({ x: o.lengthM, y: o.widthM })),
  ];
  const unusedBoards = [
    ...(freeSheets > 0 ? [newBoard] : []),
    ...[...freeOffcuts.values()]
      .filter((o) => o.qty > 0)
      .map((o) => ({ x: o.lengthM, y: o.widthM })),
  ];
  const fits = (x: number, y: number, b: Size) => x <= b.x + EPS && y <= b.y + EPS;
  for (const u of layout.unplaced) {
    const p = byRef.get(u.ref);
    if (!p) continue;
    const straight = (b: Size) => fits(p.lengthM, p.widthM, b);
    const turned = (b: Size) => fits(p.widthM, p.lengthM, b);
    const either = (b: Size) => straight(b) || turned(b);
    const allowed = p.grain === 'length' ? straight : p.grain === 'width' ? turned : either;
    if ([newBoard, ...unusedBoards].some(allowed)) {
      errors.push(`${u.ref}: se descartó pero entraba`);
      continue;
    }
    // Si solo entraba en stock ya ocupado, el motivo es el que da la placa nueva.
    const grain = stockBoards.some(allowed)
      ? either(newBoard)
      : [newBoard, ...stockBoards].some(either);
    if (grain !== (u.reason === 'grain')) errors.push(`${u.ref}: motivo ${u.reason} incorrecto`);
  }
  return errors;
}
