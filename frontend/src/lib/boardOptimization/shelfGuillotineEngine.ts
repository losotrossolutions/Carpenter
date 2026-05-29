import type { BoardLayoutEngine, BoardLayoutResult, BoardSpec, FlatPiece } from '@/lib/boardOptimization/types';

/**
 * MVP: orden por área decreciente, empaquetado tipo “estantería” (filas con altura variable).
 * Permite rotar 90° si mejora el encaje en la fila actual.
 * Sustituible por nesting avanzado o servicio externo.
 */
export const shelfGuillotineLayout: BoardLayoutEngine = (
  board: BoardSpec,
  pieces: FlatPiece[],
): BoardLayoutResult => {
  const boardW = Math.max(1e-9, board.width);
  const boardH = Math.max(1e-9, board.height);
  const boardArea = boardW * boardH;

  const sorted = [...pieces].sort((a, b) => b.width * b.height - a.width * a.height);

  let cursorX = 0;
  let cursorY = 0;
  let rowHeight = 0;
  const placed: BoardLayoutResult['placedPieces'] = [];
  const unplacedPieceIds: string[] = [];

  const orientationsFor = (p: FlatPiece) => {
    if (Math.abs(p.width - p.height) < 1e-9) return [{ w: p.width, h: p.height }];
    return [
      { w: p.width, h: p.height },
      { w: p.height, h: p.width },
    ];
  };

  for (const p of sorted) {
    let placedThis = false;

    for (const o of orientationsFor(p)) {
      if (o.w > boardW || o.h > boardH) continue;

      let nx = cursorX;
      let ny = cursorY;
      let nh = rowHeight;

      if (nx + o.w > boardW) {
        ny += nh;
        nx = 0;
        nh = 0;
      }

      if (ny + o.h > boardH) continue;

      placed.push({
        pieceId: p.id,
        x: nx,
        y: ny,
        width: o.w,
        height: o.h,
      });
      cursorX = nx + o.w;
      cursorY = ny;
      rowHeight = Math.max(nh, o.h);
      placedThis = true;
      break;
    }

    if (!placedThis) unplacedPieceIds.push(p.id);
  }

  const usedArea = placed.reduce((s, q) => s + q.width * q.height, 0);
  const wasteArea = Math.max(0, boardArea - usedArea);

  return {
    placedPieces: placed,
    wasteArea,
    boardArea,
    unplacedPieceIds,
  };
};
