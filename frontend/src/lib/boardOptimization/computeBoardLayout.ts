import type { BoardLayoutEngine, BoardLayoutResult, BoardSpec, FlatPiece } from '@/lib/boardOptimization/types';
import { collectFlatPieces } from '@/lib/boardOptimization/extractPieces';
import { shelfGuillotineLayout } from '@/lib/boardOptimization/shelfGuillotineEngine';
import type { FurnitureModule } from '@/store/furnitureTypes';

export type ComputeBoardLayoutOptions = {
  engine?: BoardLayoutEngine;
  /** Si true, solo piezas cuyo prisma tenga espesor ~board.thickness */
  filterByBoardThickness?: boolean;
};

const defaultEngine: BoardLayoutEngine = shelfGuillotineLayout;

/**
 * Piezas + layout en un paso. Memoizable desde React con deps [modules, board, mode, engine].
 */
export function computeBoardLayout(
  modules: FurnitureModule[],
  board: BoardSpec,
  options?: ComputeBoardLayoutOptions,
): { pieces: FlatPiece[]; layout: BoardLayoutResult } {
  const engine = options?.engine ?? defaultEngine;
  const filter = options?.filterByBoardThickness ?? false;
  const pieces = collectFlatPieces(modules, {
    boardThickness: filter ? board.thickness : undefined,
    thicknessToleranceM: 0.003,
  });

  const layout = engine(board, pieces);
  return { pieces, layout };
}

export { shelfGuillotineLayout };
