import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  lockProject,
  PROJECT_TRANSACTION_OPTIONS,
} from '../../../infrastructure/prisma/lock-project';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  EDGE_BANDING_ORDER,
  HARDWARE_ORDER,
  MATERIAL_ORDER,
} from '../../furniture/domain/catalog-order';
import {
  CreateOrderData,
  CreateOrderRows,
  FurnitureRows,
  OrderChange,
  OrderChangeContext,
  OrderDetailRow,
  OrderFilter,
  OrderListRow,
  ProductionOrderRepository,
} from '../domain/production-order.repository';

const PROJECT_SELECT = { select: { id: true, name: true, clientName: true } };

async function readFurnitureRows(
  client: Prisma.TransactionClient,
  projectId: string,
): Promise<FurnitureRows> {
  const furniture = await client.furniture.findMany({
    where: { projectId },
    orderBy: { createdAt: 'asc' },
  });
  const materials = await client.material.findMany({ orderBy: MATERIAL_ORDER });
  const edgeBandings = await client.edgeBanding.findMany({ orderBy: EDGE_BANDING_ORDER });
  const hardware = await client.hardware.findMany({ orderBy: HARDWARE_ORDER });
  return { furniture, materials, edgeBandings, hardware };
}

/** Writes a change of an order, keeping its status equal to the one of its last event. */
async function writeChange(
  tx: Prisma.TransactionClient,
  { id: orderId, events }: OrderChangeContext['order'],
  change: OrderChange,
): Promise<void> {
  const setOrder = (data: Prisma.ProductionOrderUpdateInput) =>
    tx.productionOrder.update({ where: { id: orderId }, data });

  switch (change.type) {
    case 'addEvent': {
      const { status, note } = change;
      // Set here: the default of the column is the start of the transaction, which may be earlier
      // than the previous event if it waited for the lock.
      const at = new Date(Math.max(Date.now(), events[events.length - 1].at.getTime() + 1));
      await tx.productionOrderEvent.create({ data: { orderId, status, note, at } });
      await setOrder({ status });
      return;
    }
    case 'removeLastEvent':
      await tx.productionOrderEvent.delete({ where: { id: events[events.length - 1].id } });
      await setOrder({ status: events[events.length - 2].status });
      return;
    case 'addPayment':
      await tx.productionPayment.create({ data: { orderId, ...change.payment } });
      return;
    case 'removePayment':
      await tx.productionPayment.delete({ where: { id: change.paymentId } });
      return;
    case 'update':
      await setOrder({ dueDate: change.dueDate, note: change.note });
      return;
    case 'delete':
      await tx.productionOrder.delete({ where: { id: orderId } });
  }
}

@Injectable()
export class PrismaProductionOrderRepository extends ProductionOrderRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(
    issuedQuoteId: string,
    decide: (rows: CreateOrderRows) => CreateOrderData,
  ): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const where = { id: issuedQuoteId };
      // Only to know which project to lock: everything is read again once it is locked.
      const found = await tx.issuedQuote.findUnique({ where });
      if (!found) return null;
      const { projectId } = found;
      await lockProject(tx, projectId);
      const quote = await tx.issuedQuote.findUnique({ where });
      if (!quote) return null;
      const orders = await tx.productionOrder.findMany({ where: { projectId } });
      const rows = { quote, orders, ...(await readFurnitureRows(tx, projectId)) };
      const { deposit, dueDate, total, note, furnitureKey } = decide(rows);

      const order = await tx.productionOrder.create({
        data: {
          projectId,
          issuedQuoteId,
          status: 'confirmed',
          dueDate,
          total,
          note,
          furnitureKey,
        },
      });
      await tx.productionOrderEvent.create({ data: { orderId: order.id, status: 'confirmed' } });
      if (deposit) {
        await tx.productionPayment.create({ data: { orderId: order.id, ...deposit } });
      }
      return order.id;
    }, PROJECT_TRANSACTION_OPTIONS);
  }

  change(id: string, decide: (context: OrderChangeContext) => OrderChange): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const where = { id };
      // Only to know which project to lock: everything is read again once it is locked.
      const found = await tx.productionOrder.findUnique({ where });
      if (!found) return false;
      const { projectId } = found;
      await lockProject(tx, projectId);
      const order = await tx.productionOrder.findUnique({
        where,
        include: { events: { orderBy: { at: 'asc' } }, payments: true },
      });
      if (!order) return false;
      const quote = await tx.issuedQuote.findUnique({ where: { id: order.issuedQuoteId } });
      const orders = await tx.productionOrder.findMany({ where: { projectId } });
      const otherOrders = orders.filter((other) => other.id !== id);
      await writeChange(tx, order, decide({ order, quote: quote!, otherOrders }));
      return true;
    }, PROJECT_TRANSACTION_OPTIONS);
  }

  findAll({ projectId, statuses }: OrderFilter): Promise<OrderListRow[]> {
    return this.prisma.productionOrder.findMany({
      where: { projectId, status: statuses && { in: [...statuses] } },
      include: {
        project: PROJECT_SELECT,
        issuedQuote: { select: { number: true } },
        payments: true,
        events: { where: { status: 'delivered' } },
      },
      orderBy: [{ dueDate: 'asc' }, { number: 'asc' }],
    });
  }

  findById(id: string): Promise<OrderDetailRow | null> {
    return this.prisma.productionOrder.findUnique({
      where: { id },
      include: {
        project: PROJECT_SELECT,
        issuedQuote: { select: { number: true, document: true } },
        payments: { orderBy: [{ paidAt: 'asc' }, { createdAt: 'asc' }] },
        events: { orderBy: { at: 'asc' } },
      },
    });
  }

  findFurnitureRows(projectId: string): Promise<FurnitureRows> {
    return readFurnitureRows(this.prisma, projectId);
  }
}
