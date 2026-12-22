import { Prisma } from '@prisma/client';

/**
 * Cost of the whole boards of a cut layout group: boards × length × width × price per m².
 * Computed in Decimal and rounded to the cent once, at the end; returns a string with 2 decimals.
 * The engine's own (float) cost is ignored.
 */
export function sheetsCost(
  sheetCount: number,
  sheet: { lengthM: number; widthM: number },
  pricePerM2: Prisma.Decimal | number | string,
): string {
  return new Prisma.Decimal(sheetCount)
    .mul(new Prisma.Decimal(sheet.lengthM))
    .mul(new Prisma.Decimal(sheet.widthM))
    .mul(new Prisma.Decimal(pricePerM2))
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
    .toFixed(2);
}
