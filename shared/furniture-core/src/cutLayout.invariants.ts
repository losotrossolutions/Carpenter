import {
  EPS,
  MIN_REMNANT_SIDE_M,
  type CutLayoutSettings,
  type LayoutPiece,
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
 * - todas quedan dentro del área útil (sin tocar el refilado);
 * - dos piezas de la misma placa distan al menos la sierra en X o en Y (y no se superponen);
 * - los sobrantes están dentro del área útil, miden ≥ 0,15 m y no pisan ninguna pieza;
 * - el motivo de cada pieza sin colocar es el correcto.
 */
export function cutLayoutViolations(
  pieces: readonly LayoutPiece[],
  sheet: SheetSpec,
  settings: CutLayoutSettings,
  layout: { sheets: readonly Sheet[]; unplaced: readonly UnplacedPiece[] },
): string[] {
  const errors: string[] = [];
  const { sawKerfM: kerf, boardTrimM: trim } = settings;
  const minX = trim;
  const minY = trim;
  const maxX = sheet.lengthM - trim;
  const maxY = sheet.widthM - trim;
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

  for (const s of layout.sheets) {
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
  const fits = (x: number, y: number) => x <= maxX - minX + EPS && y <= maxY - minY + EPS;
  for (const u of layout.unplaced) {
    const p = byRef.get(u.ref);
    if (!p) continue;
    const straight = fits(p.lengthM, p.widthM);
    const turned = fits(p.widthM, p.lengthM);
    const allowed =
      p.grain === 'length' ? straight : p.grain === 'width' ? turned : straight || turned;
    if (allowed) errors.push(`${u.ref}: se descartó pero entraba`);
    else if ((straight || turned) !== (u.reason === 'grain')) {
      errors.push(`${u.ref}: motivo ${u.reason} incorrecto`);
    }
  }
  return errors;
}
