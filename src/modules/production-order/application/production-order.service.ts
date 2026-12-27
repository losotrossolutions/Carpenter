import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { allowedTransitions, furnitureKey, type ProductionStatus } from '@core/production';
import {
  furnitureToCoreModule,
  toFurnitureCatalog,
} from '../../furniture/domain/furniture-core.mapper';
import { fitsBalance } from '../domain/order-balance';
import {
  CreatePaymentData,
  FurnitureRows,
  OrderChange,
  OrderChangeContext,
  ProductionOrderRepository,
} from '../domain/production-order.repository';
import {
  ProductionOrderDetail,
  ProductionOrderSummary,
  toOrderDetail,
  toOrderSummary,
} from '../domain/production-order.response';
import { ChangeStatusDto } from '../dto/change-status.dto';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { CreateProductionOrderDto } from '../dto/create-production-order.dto';
import { ProductionOrderQueryDto } from '../dto/production-order-query.dto';
import { UpdateProductionOrderDto } from '../dto/update-production-order.dto';

/** Key of the furniture as the engine reads it (see `furnitureKey`). */
function keyOf({ furniture, materials, edgeBandings, hardware }: FurnitureRows): string {
  const catalog = toFurnitureCatalog(materials, edgeBandings, hardware);
  return furnitureKey(furniture.map((row) => furnitureToCoreModule(row, catalog)));
}

/** `YYYY-MM-DD` as midnight UTC, what a `@db.Date` column keeps. */
function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

function toPaymentData({ amount, paidAt, method, note }: CreatePaymentDto): CreatePaymentData {
  return { amount: new Prisma.Decimal(amount), paidAt: toDate(paidAt), method, note: note ?? null };
}

@Injectable()
export class ProductionOrderService {
  constructor(private readonly repository: ProductionOrderRepository) {}

  async create(dto: CreateProductionOrderDto): Promise<ProductionOrderDetail> {
    const { issuedQuoteId } = dto;
    const id = await this.repository.create(issuedQuoteId, ({ quote, orders, ...rows }) => {
      if (quote.voidedAt) {
        throw new BadRequestException(`IssuedQuote with id ${issuedQuoteId} is void`);
      }
      if (orders.some((order) => order.status !== 'cancelled')) {
        throw new ConflictException('The project already has an active production order');
      }
      const deposit = dto.deposit ? toPaymentData(dto.deposit) : null;
      if (deposit && !fitsBalance(quote.total, [], deposit.amount)) {
        throw new BadRequestException('The deposit exceeds the total of the order');
      }
      return {
        dueDate: toDate(dto.dueDate),
        total: quote.total,
        note: dto.note ?? null,
        furnitureKey: keyOf(rows),
        deposit,
      };
    });
    if (id === null) {
      throw new NotFoundException(`IssuedQuote with id ${issuedQuoteId} not found`);
    }
    return this.findOne(id);
  }

  async changeStatus(
    id: string,
    { status, note }: ChangeStatusDto,
  ): Promise<ProductionOrderDetail> {
    await this.change(id, ({ order }) => {
      if (!allowedTransitions(order.status as ProductionStatus).includes(status)) {
        throw new BadRequestException(`Cannot change from ${order.status} to ${status}`);
      }
      return { type: 'addEvent', status, note: note ?? null };
    });
    return this.findOne(id);
  }

  async undoStatus(id: string): Promise<ProductionOrderDetail> {
    await this.change(id, ({ order, quote, otherOrders }) => {
      if (order.events.length < 2) {
        throw new ConflictException('The creation of the order cannot be undone');
      }
      // Undoing a cancellation makes the order active again: same rules as to create it.
      if (order.status === 'cancelled') {
        if (otherOrders.some((other) => other.status !== 'cancelled')) {
          throw new ConflictException('The project already has an active production order');
        }
        if (quote.voidedAt) {
          throw new ConflictException('The issued quote of the order is void');
        }
      }
      return { type: 'removeLastEvent' };
    });
    return this.findOne(id);
  }

  async addPayment(id: string, dto: CreatePaymentDto): Promise<ProductionOrderDetail> {
    await this.change(id, ({ order }) => {
      if (order.status === 'cancelled') {
        throw new BadRequestException('A cancelled order does not accept payments');
      }
      const payment = toPaymentData(dto);
      const paid = order.payments.map((p) => p.amount);
      if (!fitsBalance(order.total, paid, payment.amount)) {
        throw new BadRequestException('The payment exceeds the balance of the order');
      }
      return { type: 'addPayment', payment };
    });
    return this.findOne(id);
  }

  removePayment(id: string, paymentId: string): Promise<void> {
    return this.change(id, ({ order }) => {
      if (!order.payments.some((payment) => payment.id === paymentId)) {
        throw new NotFoundException(`ProductionPayment with id ${paymentId} not found`);
      }
      return { type: 'removePayment', paymentId };
    });
  }

  async update(
    id: string,
    { dueDate, note }: UpdateProductionOrderDto,
  ): Promise<ProductionOrderDetail> {
    await this.change(id, () => ({
      type: 'update',
      dueDate: dueDate === undefined ? undefined : toDate(dueDate),
      note,
    }));
    return this.findOne(id);
  }

  remove(id: string): Promise<void> {
    return this.change(id, ({ order }) => {
      if (order.status !== 'cancelled' || order.payments.length > 0) {
        throw new ConflictException('Only a cancelled order without payments can be deleted');
      }
      return { type: 'delete' };
    });
  }

  private async change(
    id: string,
    decide: (context: OrderChangeContext) => OrderChange,
  ): Promise<void> {
    if (!(await this.repository.change(id, decide))) {
      throw new NotFoundException(`ProductionOrder with id ${id} not found`);
    }
  }

  async findAll({ projectId, status }: ProductionOrderQueryDto): Promise<ProductionOrderSummary[]> {
    const rows = await this.repository.findAll({ projectId, statuses: status });
    return rows.map(toOrderSummary);
  }

  async findOne(id: string): Promise<ProductionOrderDetail> {
    const row = await this.repository.findById(id);
    if (!row) {
      throw new NotFoundException(`ProductionOrder with id ${id} not found`);
    }
    const rows = await this.repository.findFurnitureRows(row.projectId);
    return toOrderDetail(row, keyOf(rows) !== row.furnitureKey);
  }
}
