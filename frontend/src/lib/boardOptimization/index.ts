/**
 * Optimizador de una sola placa (MVP).
 * @deprecated Usar {@link buildCutLayout} de `@core/cutLayout` (plan de corte multi-placa).
 * Nada del frontend importa ya este módulo; se conserva solo por compatibilidad.
 */
export type {
  /** @deprecated Sin reemplazo: el plan de corte usa la placa de cada material. */
  BoardProjectMode,
  /** @deprecated Usar `SheetSpec` de `@core/cutLayout`. */
  BoardSpec,
  /** @deprecated Usar `LayoutPiece` de `@core/cutLayout`. */
  FlatPiece,
  /** @deprecated Usar `Placement` de `@core/cutLayout`. */
  PlacedPiece,
  /** @deprecated Usar `CutLayoutGroup` de `@core/cutLayout`. */
  BoardLayoutResult,
  /** @deprecated Usar `SheetLayoutEngine` de `@core/cutLayout`. */
  BoardLayoutEngine,
} from '@/lib/boardOptimization/types';

/** @deprecated Usar `buildCutList` de `@core/cutList`. */
export { extractPieces, collectFlatPieces } from '@/lib/boardOptimization/extractPieces';

/** @deprecated Usar `guillotineLayout` de `@core/cutLayout`. */
export { shelfGuillotineLayout } from '@/lib/boardOptimization/shelfGuillotineEngine';
/** @deprecated Usar `buildCutLayout` de `@core/cutLayout`. */
export { computeBoardLayout } from '@/lib/boardOptimization/computeBoardLayout';
