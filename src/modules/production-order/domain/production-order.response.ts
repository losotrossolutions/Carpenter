import type { Prisma, ProductionOrderEvent, ProductionPayment } from '@prisma/client';
import { formatAmount, orderBalance, paidTotal } from './order-balance';
import type { OrderDetailRow, OrderListRow } from './production-order.repository';

export type PaymentResponse = Omit<ProductionPayment, 'amount' | 'paidAt'> & {
  amount: string;
  /** `YYYY-MM-DD`. */
  paidAt: string;
};

export type ProductionOrderSummary = {
  id: string;
  number: number;
  projectId: string;
  issuedQuoteId: string;
  createdAt: Date;
  status: string;
  /** `YYYY-MM-DD`. */
  dueDate: string;
  total: string;
  note: string | null;
  project: OrderListRow['project'];
  issuedQuoteNumber: number;
  paid: string;
  balance: string;
  /** Date of the delivery event; null if it is not delivered. */
  deliveredAt: Date | null;
};

export type ProductionOrderDetail = ProductionOrderSummary & {
  events: ProductionOrderEvent[];
  payments: PaymentResponse[];
  /** Frozen document of the issued quote. */
  document: Prisma.JsonValue;
  /** The furniture of the project is no longer the one the order was created with. */
  furnitureChanged: boolean;
};

/** `@db.Date` columns come as midnight UTC: the day is read in UTC so it does not move. */
function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function toOrderSummary(row: OrderListRow): ProductionOrderSummary {
  const amounts = row.payments.map((p) => p.amount);
  const delivery =
    row.status === 'delivered' ? row.events.filter((e) => e.status === 'delivered') : [];
  return {
    id: row.id,
    number: row.number,
    projectId: row.projectId,
    issuedQuoteId: row.issuedQuoteId,
    createdAt: row.createdAt,
    status: row.status,
    dueDate: formatDate(row.dueDate),
    total: formatAmount(row.total),
    note: row.note,
    project: row.project,
    issuedQuoteNumber: row.issuedQuote.number,
    paid: formatAmount(paidTotal(amounts)),
    balance: formatAmount(orderBalance(row.total, amounts)),
    deliveredAt: delivery.at(-1)?.at ?? null,
  };
}

export function toOrderDetail(
  row: OrderDetailRow,
  furnitureChanged: boolean,
): ProductionOrderDetail {
  return {
    ...toOrderSummary(row),
    events: row.events,
    payments: row.payments.map((p) => ({
      ...p,
      amount: formatAmount(p.amount),
      paidAt: formatDate(p.paidAt),
    })),
    document: row.issuedQuote.document,
    furnitureChanged,
  };
}
