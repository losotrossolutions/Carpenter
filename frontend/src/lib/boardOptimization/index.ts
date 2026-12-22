/**
 * Compatibilidad: el optimizador de una sola placa se reemplazó por el plan de corte
 * multi-placa de `@core/cutLayout`. Este módulo solo reexporta el motor nuevo.
 */
import {
  buildCutLayout as coreBuildCutLayout,
  guillotineLayout as coreGuillotineLayout,
} from '@core/cutLayout';
import type {
  CutLayout as CoreCutLayout,
  CutLayoutGroup as CoreCutLayoutGroup,
  CutLayoutSettings as CoreCutLayoutSettings,
  LayoutPiece as CoreLayoutPiece,
  Placement as CorePlacement,
  Sheet as CoreSheet,
  SheetLayoutEngine as CoreSheetLayoutEngine,
  SheetSpec as CoreSheetSpec,
} from '@core/cutLayout';

/** @deprecated Usar {@link buildCutLayout} de @core/cutLayout */
export const buildCutLayout = coreBuildCutLayout;
/** @deprecated Usar {@link guillotineLayout} de @core/cutLayout */
export const guillotineLayout = coreGuillotineLayout;
/** @deprecated Usar {@link SheetLayoutEngine} de @core/cutLayout */
export type SheetLayoutEngine = CoreSheetLayoutEngine;
/** @deprecated Usar {@link CutLayout} de @core/cutLayout */
export type CutLayout = CoreCutLayout;
/** @deprecated Usar {@link CutLayoutGroup} de @core/cutLayout */
export type CutLayoutGroup = CoreCutLayoutGroup;
/** @deprecated Usar {@link Sheet} de @core/cutLayout */
export type Sheet = CoreSheet;
/** @deprecated Usar {@link Placement} de @core/cutLayout */
export type Placement = CorePlacement;
/** @deprecated Usar {@link LayoutPiece} de @core/cutLayout */
export type LayoutPiece = CoreLayoutPiece;
/** @deprecated Usar {@link SheetSpec} de @core/cutLayout */
export type SheetSpec = CoreSheetSpec;
/** @deprecated Usar {@link CutLayoutSettings} de @core/cutLayout */
export type CutLayoutSettings = CoreCutLayoutSettings;
