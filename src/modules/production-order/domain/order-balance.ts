import { Prisma } from '@prisma/client';

/** Importe al centavo, como lo guarda la columna `Decimal(12, 2)`. */
function toCents(amount: Prisma.Decimal): Prisma.Decimal {
  return amount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/** Suma de los pagos de una orden. */
export function paidTotal(payments: readonly Prisma.Decimal[]): Prisma.Decimal {
  return payments.reduce((sum, amount) => sum.plus(amount), new Prisma.Decimal(0));
}

/** Saldo por cobrar: total − pagos. */
export function orderBalance(
  total: Prisma.Decimal,
  payments: readonly Prisma.Decimal[],
): Prisma.Decimal {
  return total.minus(paidTotal(payments));
}

/** Si un pago nuevo no deja el saldo negativo. */
export function fitsBalance(
  total: Prisma.Decimal,
  payments: readonly Prisma.Decimal[],
  amount: Prisma.Decimal,
): boolean {
  return toCents(amount).lte(orderBalance(total, payments));
}

/** Importe como viaja en la API: string con 2 decimales. */
export function formatAmount(amount: Prisma.Decimal): string {
  return amount.toFixed(2);
}
