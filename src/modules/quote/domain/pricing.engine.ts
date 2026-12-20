import { Prisma } from '@prisma/client';
import type { computeFurniturePricing } from './furniture-pricing';

export type ModulePricingInput = {
  width: number;
  height: number;
  depth: number;
  materialUnitPrice: Prisma.Decimal;
};

/**
 * Volume = width × height × depth (same units as stored dimensions).
 */
export function computeVolume(width: number, height: number, depth: number): Prisma.Decimal {
  return new Prisma.Decimal(width).mul(height).mul(depth);
}

/**
 * @deprecated Use {@link computeFurniturePricing} (cut-list based, one board face per piece).
 * Line total = volume × material unit price.
 */
export function computeModuleLineTotal(input: ModulePricingInput): Prisma.Decimal {
  const volume = computeVolume(input.width, input.height, input.depth);
  return volume.mul(input.materialUnitPrice);
}

export function sumDecimals(values: readonly Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce((acc, v) => acc.add(v), new Prisma.Decimal(0));
}

/**
 * @deprecated Use {@link computeFurniturePricing} (cut-list based, one board face per piece).
 * Sum of (volume × material price) for every module row.
 */
export function computeProjectTotalFromModules(
  modules: readonly ModulePricingInput[],
): Prisma.Decimal {
  const lines = modules.map((m) => computeModuleLineTotal(m));
  return sumDecimals(lines);
}
