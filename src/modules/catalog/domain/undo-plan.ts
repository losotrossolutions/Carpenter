import { Prisma } from '@prisma/client';
import type { CatalogEntity } from '@core/catalogLimits';
import type { AdjustmentChange, AdjustmentItem } from './price-adjustment';

/** A change of the adjustment being undone, as stored. */
export type RecordedChange = {
  entity: CatalogEntity;
  entityId: string;
  oldPrice: Prisma.Decimal;
  newPrice: Prisma.Decimal;
};

export type SkippedChange = {
  entity: CatalogEntity;
  entityId: string;
  /** null si el ítem se borró: el historial no guarda nombres. */
  name: string | null;
  reason: 'changed' | 'deleted';
};

export type UndoPlan = {
  /** Price changes to apply: `oldPrice` is the current one, `newPrice` the one being restored. */
  restore: AdjustmentChange[];
  skipped: SkippedChange[];
};

/** Only the items that still have the price left by the adjustment go back to the previous one. */
export function planUndo(changes: RecordedChange[], currentItems: AdjustmentItem[]): UndoPlan {
  const items = new Map(currentItems.map((item) => [`${item.entity}:${item.entityId}`, item]));
  const plan: UndoPlan = { restore: [], skipped: [] };

  for (const { entity, entityId, oldPrice, newPrice } of changes) {
    const item = items.get(`${entity}:${entityId}`);
    if (!item) {
      plan.skipped.push({ entity, entityId, name: null, reason: 'deleted' });
    } else if (!item.price.equals(newPrice)) {
      plan.skipped.push({ entity, entityId, name: item.name, reason: 'changed' });
    } else {
      plan.restore.push({
        entity,
        entityId,
        name: item.name,
        oldPrice: newPrice,
        newPrice: oldPrice,
      });
    }
  }

  return plan;
}
