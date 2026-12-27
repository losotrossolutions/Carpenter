import type {
  EdgeBanding,
  Furniture,
  Hardware,
  IssuedQuote,
  Material,
  Prisma,
  ProductionOrder,
  ProductionOrderEvent,
  ProductionPayment,
  Project,
} from '@prisma/client';
import type { PaymentMethod, ProductionStatus } from '@core/production';

/** Furniture of a project and the catalog (in the order GET returns it) to normalize it. */
export type FurnitureRows = {
  furniture: readonly Furniture[];
  materials: readonly Material[];
  edgeBandings: readonly EdgeBanding[];
  hardware: readonly Hardware[];
};

/** What is read, with the project locked, before creating an order. */
export type CreateOrderRows = FurnitureRows & {
  quote: IssuedQuote;
  /** Every order of the project of the quote. */
  orders: readonly Pick<ProductionOrder, 'status'>[];
};

export type CreatePaymentData = {
  amount: Prisma.Decimal;
  paidAt: Date;
  method: PaymentMethod;
  note: string | null;
};

export type CreateOrderData = {
  dueDate: Date;
  total: Prisma.Decimal;
  note: string | null;
  furnitureKey: string;
  /** First payment. */
  deposit: CreatePaymentData | null;
};

/** An order about to change, read with its project locked. */
export type OrderChangeContext = {
  order: ProductionOrder & {
    /** By date. */
    events: ProductionOrderEvent[];
    payments: ProductionPayment[];
  };
  quote: Pick<IssuedQuote, 'voidedAt'>;
  /** The rest of the orders of the project. */
  otherOrders: readonly Pick<ProductionOrder, 'status'>[];
};

export type OrderChange =
  /** The status of the order becomes the one of the new event. */
  | { type: 'addEvent'; status: ProductionStatus; note: string | null }
  /** The status of the order goes back to the one of the previous event. */
  | { type: 'removeLastEvent' }
  | { type: 'addPayment'; payment: CreatePaymentData }
  | { type: 'removePayment'; paymentId: string }
  | { type: 'update'; dueDate?: Date; note?: string | null }
  | { type: 'delete' };

export type OrderFilter = {
  projectId?: string;
  statuses?: readonly ProductionStatus[];
};

export type OrderListRow = ProductionOrder & {
  project: Pick<Project, 'id' | 'name' | 'clientName'>;
  issuedQuote: Pick<IssuedQuote, 'number'>;
  payments: ProductionPayment[];
  /** In the list, only the delivery ones; in the detail, all of them by date. */
  events: ProductionOrderEvent[];
};

export type OrderDetailRow = OrderListRow & {
  issuedQuote: Pick<IssuedQuote, 'number' | 'document'>;
};

export abstract class ProductionOrderRepository {
  /**
   * Creates the order, its `confirmed` event and its deposit in one transaction that locks the
   * project and reads again before writing: `decide` says what to write (or throws, rolling back).
   * Resolves to the id of the order, or `null` if the issued quote does not exist.
   */
  abstract create(
    issuedQuoteId: string,
    decide: (rows: CreateOrderRows) => CreateOrderData,
  ): Promise<string | null>;

  /**
   * Changes an order in one transaction that locks its project and reads again before writing:
   * `decide` says what to write (or throws, rolling back).
   * Resolves to `false` if the order does not exist.
   */
  abstract change(
    id: string,
    decide: (context: OrderChangeContext) => OrderChange,
  ): Promise<boolean>;

  /** Ordered by due date and number. */
  abstract findAll(filter: OrderFilter): Promise<OrderListRow[]>;

  abstract findById(id: string): Promise<OrderDetailRow | null>;

  abstract findFurnitureRows(projectId: string): Promise<FurnitureRows>;
}
