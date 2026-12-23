import { PriceAdjustment, PriceChange } from '@prisma/client';
import type { CatalogEntity, CatalogTargets } from '@core/catalogLimits';
import type { AdjustmentChange, AdjustmentItem } from './price-adjustment';
import type { SkippedChange } from './undo-plan';

export type ApplyAdjustmentData = {
  percent: number;
  roundTo: number;
  targets: CatalogTargets;
  changes: AdjustmentChange[];
};

export type PriceAdjustmentWithCount = PriceAdjustment & { _count: { changes: number } };

export type UndoResult = {
  restored: AdjustmentChange[];
  skipped: SkippedChange[];
};

export abstract class CatalogRepository {
  /**
   * Restores the untouched prices, records them with `isUndo` and sets `undoneAt`: all or
   * nothing. `null` if the adjustment was already undone.
   */
  abstract undoAdjustment(id: string): Promise<UndoResult | null>;
  /** Items of the catalogs in scope; ids that do not exist are simply missing. */
  abstract findItems(targets: CatalogTargets): Promise<AdjustmentItem[]>;
  /** Updates every price and records the adjustment and its changes: all or nothing. */
  abstract applyAdjustment(data: ApplyAdjustmentData): Promise<PriceAdjustment>;
  /** Newest first. The count leaves out the changes that undo the adjustment. */
  abstract findAdjustments(limit: number): Promise<PriceAdjustmentWithCount[]>;
  abstract findAdjustmentById(id: string): Promise<PriceAdjustment | null>;
  /** History of one item, newest first. */
  abstract findPriceChanges(
    entity: CatalogEntity,
    entityId: string,
    limit: number,
  ): Promise<PriceChange[]>;
  /** The newest change of each entity + entityId; items without history are missing. */
  abstract findLatestPriceChanges(): Promise<PriceChange[]>;
}
