export type {
  BoardProjectMode,
  BoardSpec,
  FlatPiece,
  PlacedPiece,
  BoardLayoutResult,
  BoardLayoutEngine,
} from '@/lib/boardOptimization/types';

export { extractPieces, collectFlatPieces } from '@/lib/boardOptimization/extractPieces';

export { shelfGuillotineLayout } from '@/lib/boardOptimization/shelfGuillotineEngine';
export { computeBoardLayout } from '@/lib/boardOptimization/computeBoardLayout';
