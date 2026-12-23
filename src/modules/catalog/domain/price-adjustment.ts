import { Prisma } from '@prisma/client';
import type { CatalogEntity } from '@core/catalogLimits';

const MIN_PRICE = new Prisma.Decimal('0.01');

export type AdjustmentItem = {
  entity: CatalogEntity;
  entityId: string;
  name: string;
  price: Prisma.Decimal;
};

export type AdjustmentChange = {
  entity: CatalogEntity;
  entityId: string;
  name: string;
  oldPrice: Prisma.Decimal;
  newPrice: Prisma.Decimal;
};

/**
 * `price × (1 + percent / 100)` rounded half up to a multiple of `roundTo`, never below 0.01.
 */
export function adjustPrice(
  price: Prisma.Decimal,
  percent: Prisma.Decimal | number,
  roundTo: Prisma.Decimal | number,
): Prisma.Decimal {
  const step = new Prisma.Decimal(roundTo);
  const raw = price.mul(new Prisma.Decimal(percent).div(100).add(1));
  const rounded = raw.div(step).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).mul(step);
  return Prisma.Decimal.max(rounded, MIN_PRICE);
}

/** Changes of a bulk adjustment; items whose price stays the same are left out. */
export function computeAdjustmentChanges(
  items: AdjustmentItem[],
  percent: Prisma.Decimal | number,
  roundTo: Prisma.Decimal | number,
): AdjustmentChange[] {
  return items.flatMap(({ entity, entityId, name, price }) => {
    const newPrice = adjustPrice(price, percent, roundTo);
    if (newPrice.equals(price)) return [];
    return [{ entity, entityId, name, oldPrice: price, newPrice }];
  });
}
