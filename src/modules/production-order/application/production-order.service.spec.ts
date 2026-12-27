import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ORDER_CATALOG, referenceModules } from '@core/purchaseOrder.fixture';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { PrismaProductionOrderRepository } from '../infrastructure/prisma-production-order.repository';
import { ProductionOrderService } from './production-order.service';

type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;
type OrderBy = Record<string, 'asc' | 'desc'>;

const DOCUMENT = { number: 7, projectName: 'Cocina' };

/** Copia que conserva `Date` y `Decimal` (structuredClone les quita el prototipo). */
function clone<T>(value: T): T {
  if (Array.isArray(value)) return value.map(clone) as T;
  if (value instanceof Date) return new Date(value) as T;
  if (value === null || typeof value !== 'object' || value instanceof Prisma.Decimal) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)])) as T;
}

/** Base de datos en memoria: un proyecto con un presupuesto emitido de ARS 500.000,00. */
function database() {
  const project = (id: string, name: string) => ({
    id,
    name,
    clientName: 'Ana',
    clientPhone: '123',
    sawKerfM: 0.004,
    boardTrimM: 0.01,
  });
  const quote = (id: string, projectId: string, number: number) => ({
    id,
    projectId,
    number,
    total: new Prisma.Decimal('500000'),
    document: DOCUMENT,
    voidedAt: null,
  });
  return {
    project: [project('p1', 'Cocina'), project('p2', 'Placard')] as Row[],
    issuedQuote: [quote('q1', 'p1', 7), quote('q2', 'p2', 8)] as Row[],
    furniture: referenceModules().map((m, i) => ({
      ...m,
      projectId: 'p1',
      name: null,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    })) as unknown as Row[],
    material: ORDER_CATALOG.boards.map((b) => ({
      id: b.id,
      name: b.name,
      thickness: b.thickness,
      price: b.pricePerM2,
      boardWidth: b.boardWidthM,
      boardHeight: b.boardLengthM,
      hasGrain: b.hasGrain,
      color: '#ffffff',
      supplierId: b.supplierId,
    })) as Row[],
    edgeBanding: ORDER_CATALOG.edges.map((e) => ({ ...e })) as unknown as Row[],
    hardware: ORDER_CATALOG.hardware.map((h) => ({ ...h, drilling: null })) as unknown as Row[],
    productionOrder: [] as Row[],
    productionOrderEvent: [] as Row[],
    productionPayment: [] as Row[],
  };
}

type Database = ReturnType<typeof database>;
type Table = keyof Database;

/** Cliente Prisma falso: anota cada llamada y la transacción restaura los datos si falla. */
function fakePrisma(db: Database) {
  const calls: string[] = [];
  let sequence = 0;

  const matches = (row: Row, where: Where = {}) =>
    Object.entries(where).every(([key, value]) => {
      if (value === undefined) return true;
      if (value && typeof value === 'object' && 'in' in value) {
        return (value as { in: unknown[] }).in.includes(row[key]);
      }
      return row[key] === value;
    });

  const sorted = (rows: Row[], orderBy: OrderBy | OrderBy[] = []) =>
    [...rows].sort((a, b) => {
      for (const order of Array.isArray(orderBy) ? orderBy : [orderBy]) {
        const [key, direction] = Object.entries(order)[0];
        const [x, y] = [a[key] as number, b[key] as number];
        if (x < y) return direction === 'asc' ? -1 : 1;
        if (x > y) return direction === 'asc' ? 1 : -1;
      }
      return 0;
    });

  /** Lo que `include` suma a una orden. */
  const related = (row: Row, include: Record<string, any> = {}) => {
    const result: Record<string, unknown> = { ...row };
    const pick = (source: Row, select?: Record<string, boolean>) =>
      select
        ? Object.fromEntries(Object.keys(select).map((k) => [k, source[k]]))
        : { ...source };
    for (const [key, args] of Object.entries(include)) {
      if (key === 'project' || key === 'issuedQuote') {
        const id = row[`${key}Id`];
        result[key] = pick(db[key].find((r) => r.id === id)!, args.select);
      } else {
        const table = key === 'events' ? 'productionOrderEvent' : 'productionPayment';
        const rows = db[table].filter((r) => r.orderId === row.id && matches(r, args.where));
        result[key] = sorted(rows, args.orderBy);
      }
    }
    return result;
  };

  const table = (name: Table) => ({
    findMany: async (args: { where?: Where; orderBy?: OrderBy; include?: object } = {}) => {
      calls.push(`${name}.findMany`);
      const rows = sorted(
        db[name].filter((r) => matches(r, args.where)),
        args.orderBy,
      );
      return clone(rows.map((r) => related(r, args.include as Record<string, any>)));
    },
    findUnique: async ({ where, include }: { where: Where; include?: object }) => {
      calls.push(`${name}.findUnique`);
      const row = db[name].find((r) => matches(r, where));
      return row ? clone(related(row, include as Record<string, any>)) : null;
    },
    create: async ({ data }: { data: Record<string, unknown> }) => {
      calls.push(`${name}.create`);
      const n = ++sequence;
      const now = new Date(Date.UTC(2026, 11, 27, 12, 0, n));
      const row: Row = { id: `${name}-${n}`, note: null, ...clone(data) };
      if (name === 'productionOrder') {
        row.number = db.productionOrder.length + 1;
        row.createdAt = now;
      }
      if (name === 'productionOrderEvent') row.at ??= now;
      if (name === 'productionPayment') row.createdAt = now;
      db[name].push(row);
      return clone(row);
    },
    update: async ({ where, data }: { where: Where; data: Record<string, unknown> }) => {
      calls.push(`${name}.update`);
      const row = db[name].find((r) => matches(r, where))!;
      for (const [key, value] of Object.entries(data)) {
        if (value !== undefined) row[key] = clone(value);
      }
      return clone(row);
    },
    delete: async ({ where }: { where: Where }) => {
      calls.push(`${name}.delete`);
      const index = db[name].findIndex((r) => matches(r, where));
      const [row] = db[name].splice(index, 1);
      return clone(row);
    },
  });

  const client = {
    project: table('project'),
    issuedQuote: table('issuedQuote'),
    furniture: table('furniture'),
    material: table('material'),
    edgeBanding: table('edgeBanding'),
    hardware: table('hardware'),
    productionOrder: table('productionOrder'),
    productionOrderEvent: table('productionOrderEvent'),
    productionPayment: table('productionPayment'),
    $queryRaw: jest.fn(async (query: Prisma.Sql) => {
      calls.push(`$queryRaw ${query.sql}`);
      return [];
    }),
  };
  const prisma = {
    ...client,
    $transaction: async (fn: (tx: typeof client) => Promise<unknown>) => {
      const before = clone(db);
      try {
        return await fn(client);
      } catch (e) {
        Object.assign(db, before);
        throw e;
      }
    },
  };
  return { prisma, client, calls };
}

function setup() {
  const db = database();
  const { prisma, client, calls } = fakePrisma(db);
  const repository = new PrismaProductionOrderRepository(prisma as unknown as PrismaService);
  return { db, client, calls, service: new ProductionOrderService(repository) };
}

const SENA = { amount: 200_000, paidAt: '2026-12-27', method: 'transfer' as const };
const ALTA = { issuedQuoteId: 'q1', dueDate: '2027-01-15' };

describe('ProductionOrderService: crear', () => {
  it('con seña guarda orden, evento y pago: número 1 y saldo 300.000,00', async () => {
    const { db, service } = setup();

    const order = await service.create({ ...ALTA, note: 'Entregar de tarde', deposit: SENA });

    expect(order).toMatchObject({
      number: 1,
      status: 'confirmed',
      dueDate: '2027-01-15',
      total: '500000.00',
      paid: '200000.00',
      balance: '300000.00',
      note: 'Entregar de tarde',
      issuedQuoteNumber: 7,
      project: { id: 'p1', name: 'Cocina', clientName: 'Ana' },
      deliveredAt: null,
      furnitureChanged: false,
    });
    expect(order.events).toEqual([expect.objectContaining({ status: 'confirmed' })]);
    expect(order.payments).toEqual([
      expect.objectContaining({
        amount: '200000.00',
        paidAt: '2026-12-27',
        method: 'transfer',
        note: null,
      }),
    ]);
    expect(db.productionOrder).toHaveLength(1);
    expect(db.productionOrderEvent).toHaveLength(1);
    expect(db.productionPayment).toHaveLength(1);
    expect(db.productionOrder[0].dueDate).toEqual(new Date('2027-01-15T00:00:00.000Z'));
  });

  it('sin seña no crea pagos y el saldo es el total', async () => {
    const { db, service } = setup();

    const order = await service.create(ALTA);

    expect(order).toMatchObject({ paid: '0.00', balance: '500000.00', note: null, payments: [] });
    expect(db.productionPayment).toEqual([]);
  });

  it('acepta una seña igual al total', async () => {
    const { service } = setup();

    const order = await service.create({ ...ALTA, deposit: { ...SENA, amount: 500_000 } });

    expect(order.balance).toBe('0.00');
  });

  it('si falla a mitad no deja nada', async () => {
    const { db, client, service } = setup();
    client.productionPayment.create = async () => {
      throw new Error('boom');
    };

    await expect(service.create({ ...ALTA, deposit: SENA })).rejects.toThrow('boom');

    expect(db.productionOrder).toEqual([]);
    expect(db.productionOrderEvent).toEqual([]);
    expect(db.productionPayment).toEqual([]);
  });

  it('bloquea la fila del proyecto y relee antes de escribir', async () => {
    const { calls, service } = setup();

    await service.create(ALTA);

    const lock = calls.findIndex((c) => c.startsWith('$queryRaw') && c.includes('FOR UPDATE'));
    const firstWrite = calls.indexOf('productionOrder.create');
    expect(lock).toBeGreaterThan(-1);
    for (const read of ['issuedQuote.findUnique', 'productionOrder.findMany', 'furniture.findMany']) {
      const after = calls.indexOf(read, lock);
      expect(after).toBeGreaterThan(lock);
      expect(after).toBeLessThan(firstWrite);
    }
  });

  it('responde 404 sin presupuesto', async () => {
    const { db, service } = setup();
    await expect(service.create({ ...ALTA, issuedQuoteId: 'q9' })).rejects.toThrow(
      NotFoundException,
    );
    expect(db.productionOrder).toEqual([]);
  });

  it('responde 400 con el presupuesto anulado', async () => {
    const { db, service } = setup();
    db.issuedQuote[0].voidedAt = new Date();
    await expect(service.create(ALTA)).rejects.toThrow(BadRequestException);
    expect(db.productionOrder).toEqual([]);
  });

  it('responde 400 si la seña supera el total', async () => {
    const { db, service } = setup();
    await expect(
      service.create({ ...ALTA, deposit: { ...SENA, amount: 500_000.01 } }),
    ).rejects.toThrow(BadRequestException);
    expect(db.productionOrder).toEqual([]);
  });

  it.each(['confirmed', 'cutting', 'ready', 'delivered'])(
    'responde 409 si el proyecto ya tiene una orden en %s',
    async (status) => {
      const { db, service } = setup();
      await service.create(ALTA);
      db.productionOrder[0].status = status;

      await expect(service.create(ALTA)).rejects.toThrow(ConflictException);
      expect(db.productionOrder).toHaveLength(1);
    },
  );

  it('después de cancelar la primera se puede crear otra, la número 2', async () => {
    const { db, service } = setup();
    await service.create(ALTA);
    db.productionOrder[0].status = 'cancelled';

    await expect(service.create(ALTA)).resolves.toMatchObject({ number: 2, status: 'confirmed' });
  });
});

describe('ProductionOrderService: lista y detalle', () => {
  /** Dos órdenes: la del proyecto p2 vence antes que la del p1. */
  async function twoOrders() {
    const context = setup();
    await context.service.create({ ...ALTA, deposit: SENA });
    await context.service.create({ issuedQuoteId: 'q2', dueDate: '2027-01-10' });
    context.calls.length = 0;
    return context;
  }

  it('ordena por fecha de entrega y número, con proyecto, presupuesto, pagado y saldo', async () => {
    const { calls, service } = await twoOrders();

    const list = await service.findAll({});

    expect(list.map((o) => o.number)).toEqual([2, 1]);
    expect(list[1]).toMatchObject({
      dueDate: '2027-01-15',
      total: '500000.00',
      paid: '200000.00',
      balance: '300000.00',
      issuedQuoteNumber: 7,
      project: { id: 'p1', name: 'Cocina', clientName: 'Ana' },
      deliveredAt: null,
    });
    expect(Object.keys(list[1].project)).toEqual(['id', 'name', 'clientName']);
    expect(list[1]).not.toHaveProperty('furnitureKey');
    expect(list[1]).not.toHaveProperty('document');
    expect(calls).toEqual(['productionOrder.findMany']);
  });

  it('a igual fecha, ordena por número', async () => {
    const { db, service } = await twoOrders();
    db.productionOrder[1].dueDate = db.productionOrder[0].dueDate;

    expect((await service.findAll({})).map((o) => o.number)).toEqual([1, 2]);
  });

  it('filtra por proyecto y por etapas', async () => {
    const { db, service } = await twoOrders();
    db.productionOrder[1].status = 'cutting';
    const numbers = async (query: Parameters<typeof service.findAll>[0]) =>
      (await service.findAll(query)).map((o) => o.number);

    expect(await numbers({ projectId: 'p2' })).toEqual([2]);
    expect(await numbers({ status: ['confirmed'] })).toEqual([1]);
    expect(await numbers({ status: ['confirmed', 'cutting'] })).toEqual([2, 1]);
    expect(await numbers({ status: ['ready'] })).toEqual([]);
    expect(await numbers({ status: ['cutting'], projectId: 'p1' })).toEqual([]);
  });

  it('trae deliveredAt con la fecha del evento de entrega, en la lista y en el detalle', async () => {
    const { db, service } = setup();
    const { id } = await service.create(ALTA);
    const at = new Date('2027-01-14T15:30:00.000Z');
    db.productionOrder[0].status = 'delivered';
    db.productionOrderEvent.push({ id: 'e2', orderId: id, status: 'delivered', at, note: null });

    expect((await service.findAll({}))[0].deliveredAt).toEqual(at);
    const detail = await service.findOne(id);
    expect(detail.deliveredAt).toEqual(at);
    expect(detail.events.map((e) => e.status)).toEqual(['confirmed', 'delivered']);
  });

  it('el detalle trae eventos por fecha, pagos por fecha y el documento emitido', async () => {
    const { db, service } = setup();
    const { id } = await service.create({ ...ALTA, deposit: SENA });
    db.productionPayment.push({
      id: 'antes',
      orderId: id,
      amount: new Prisma.Decimal('0.1'),
      paidAt: new Date('2026-12-01'),
      method: 'cash',
      note: null,
      createdAt: new Date('2026-12-28'),
    });

    const detail = await service.findOne(id);

    expect(detail.payments.map((p) => [p.paidAt, p.amount])).toEqual([
      ['2026-12-01', '0.10'],
      ['2026-12-27', '200000.00'],
    ]);
    expect(detail).toMatchObject({ paid: '200000.10', balance: '299999.90' });
    expect(detail.document).toEqual(DOCUMENT);
    expect(detail).not.toHaveProperty('furnitureKey');
  });

  it('furnitureChanged no cambia al mover un mueble y cambia al cambiar su ancho', async () => {
    const { db, service } = setup();
    const { id } = await service.create(ALTA);
    const furniture = db.furniture[0];

    furniture.posX = 3;
    furniture.posZ = -2;
    expect((await service.findOne(id)).furnitureChanged).toBe(false);

    furniture.width = (furniture.width as number) + 0.1;
    expect((await service.findOne(id)).furnitureChanged).toBe(true);
  });

  it('responde 404 con una orden inexistente', async () => {
    const { service } = setup();
    await expect(service.findOne('no')).rejects.toThrow(NotFoundException);
  });
});

/** Una orden recién creada y las llamadas en cero. */
async function oneOrder(deposit?: typeof SENA) {
  const context = setup();
  const { id } = await context.service.create({ ...ALTA, deposit });
  context.calls.length = 0;
  return { ...context, id };
}

const statusesOf = (db: Database) => db.productionOrderEvent.map((e) => e.status);

describe('ProductionOrderService: cambiar de etapa', () => {
  it('agrega un evento con su nota y deja la etapa en la orden', async () => {
    const { db, service, id } = await oneOrder();

    const order = await service.changeStatus(id, { status: 'cutting', note: 'Sierra lista' });

    expect(order.status).toBe('cutting');
    expect(order.events.map((e) => [e.status, e.note])).toEqual([
      ['confirmed', null],
      ['cutting', 'Sierra lista'],
    ]);
    expect(db.productionOrder[0].status).toBe('cutting');
  });

  it('de En corte vuelve a Confirmada', async () => {
    const { service, id } = await oneOrder();
    await service.changeStatus(id, { status: 'cutting' });

    await expect(service.changeStatus(id, { status: 'confirmed' })).resolves.toMatchObject({
      status: 'confirmed',
    });
  });

  it.each([
    ['assembly', 'confirmed'],
    ['assembly', 'assembly'],
    ['delivered', 'ready'],
    ['cancelled', 'confirmed'],
  ] as const)('de %s a %s responde 400 sin escribir', async (from, to) => {
    const { db, service, id } = await oneOrder();
    await service.changeStatus(id, { status: from });

    await expect(service.changeStatus(id, { status: to })).rejects.toThrow(BadRequestException);

    expect(statusesOf(db)).toEqual(['confirmed', from]);
    expect(db.productionOrder[0].status).toBe(from);
  });

  it('el evento nuevo queda después del anterior aunque el reloj vaya atrasado', async () => {
    const { db, service, id } = await oneOrder();
    db.productionOrderEvent[0].at = new Date('2100-01-01T00:00:00.000Z');

    const order = await service.changeStatus(id, { status: 'cutting' });

    expect(order.events.map((e) => e.status)).toEqual(['confirmed', 'cutting']);
    expect(order.events[1].at.getTime()).toBeGreaterThan(order.events[0].at.getTime());
  });
});

describe('ProductionOrderService: deshacer', () => {
  it('entregar y deshacer vuelve a Lista y borra el evento', async () => {
    const { db, service, id } = await oneOrder();
    await service.changeStatus(id, { status: 'ready' });
    await service.changeStatus(id, { status: 'delivered' });

    const order = await service.undoStatus(id);

    expect(order).toMatchObject({ status: 'ready', deliveredAt: null });
    expect(statusesOf(db)).toEqual(['confirmed', 'ready']);
    expect(db.productionOrder[0].status).toBe('ready');
  });

  it('deshace hasta la creación y el último intento responde 409', async () => {
    const { db, service, id } = await oneOrder();
    await service.changeStatus(id, { status: 'cutting' });
    await service.changeStatus(id, { status: 'ready' });

    await expect(service.undoStatus(id)).resolves.toMatchObject({ status: 'cutting' });
    await expect(service.undoStatus(id)).resolves.toMatchObject({ status: 'confirmed' });
    await expect(service.undoStatus(id)).rejects.toThrow(ConflictException);
    expect(statusesOf(db)).toEqual(['confirmed']);
  });

  it('deshace una cancelación y vuelve a la etapa anterior', async () => {
    const { service, id } = await oneOrder();
    await service.changeStatus(id, { status: 'assembly' });
    await service.changeStatus(id, { status: 'cancelled' });

    await expect(service.undoStatus(id)).resolves.toMatchObject({ status: 'assembly' });
  });

  it('no deshace una cancelación si el proyecto tiene otra orden no cancelada', async () => {
    const { db, service, id } = await oneOrder();
    await service.changeStatus(id, { status: 'cancelled' });
    await service.create(ALTA);

    await expect(service.undoStatus(id)).rejects.toThrow(ConflictException);
    expect(db.productionOrder[0].status).toBe('cancelled');
    expect(db.productionOrderEvent).toHaveLength(3);
  });

  it('no deshace una cancelación con el presupuesto anulado', async () => {
    const { db, service, id } = await oneOrder();
    await service.changeStatus(id, { status: 'cancelled' });
    db.issuedQuote[0].voidedAt = new Date();

    await expect(service.undoStatus(id)).rejects.toThrow(ConflictException);
    expect(statusesOf(db)).toEqual(['confirmed', 'cancelled']);
  });
});

describe('ProductionOrderService: pagos', () => {
  const PAGO = { paidAt: '2027-01-10', method: 'cash' as const };

  it('300.000,01 responde 400; 300.000,00 deja saldo 0 y al borrarlo vuelve', async () => {
    const { db, service, id } = await oneOrder(SENA);

    await expect(service.addPayment(id, { ...PAGO, amount: 300_000.01 })).rejects.toThrow(
      BadRequestException,
    );
    expect(db.productionPayment).toHaveLength(1);

    const paid = await service.addPayment(id, { ...PAGO, amount: 300_000, note: 'Resto' });
    expect(paid).toMatchObject({ paid: '500000.00', balance: '0.00' });
    expect(paid.payments[1]).toMatchObject({
      amount: '300000.00',
      paidAt: '2027-01-10',
      method: 'cash',
      note: 'Resto',
    });

    await service.removePayment(id, paid.payments[1].id);
    expect((await service.findOne(id)).balance).toBe('300000.00');
  });

  it('en una orden cancelada responde 400', async () => {
    const { db, service, id } = await oneOrder();
    await service.changeStatus(id, { status: 'cancelled' });

    await expect(service.addPayment(id, { ...PAGO, amount: 1 })).rejects.toThrow(
      BadRequestException,
    );
    expect(db.productionPayment).toEqual([]);
  });

  it('no borra el pago de otra orden: 404', async () => {
    const { db, service, id } = await oneOrder();
    const other = await service.create({
      issuedQuoteId: 'q2',
      dueDate: '2027-01-10',
      deposit: SENA,
    });

    await expect(service.removePayment(id, other.payments[0].id)).rejects.toThrow(
      NotFoundException,
    );
    expect(db.productionPayment).toHaveLength(1);
  });
});

describe('ProductionOrderService: editar y borrar', () => {
  it('cambia la fecha y la nota; una nota null la borra y lo ausente no cambia', async () => {
    const { db, service, id } = await oneOrder();

    await expect(
      service.update(id, { dueDate: '2027-02-01', note: 'Llamar antes' }),
    ).resolves.toMatchObject({ dueDate: '2027-02-01', note: 'Llamar antes' });
    expect(db.productionOrder[0].dueDate).toEqual(new Date('2027-02-01T00:00:00.000Z'));

    await expect(service.update(id, { note: null })).resolves.toMatchObject({
      dueDate: '2027-02-01',
      note: null,
    });
  });

  it('borra una orden cancelada y sin pagos', async () => {
    const { db, service, id } = await oneOrder();
    await service.changeStatus(id, { status: 'cancelled' });

    await service.remove(id);

    expect(db.productionOrder).toEqual([]);
  });

  it('responde 409 si no está cancelada o tiene pagos', async () => {
    const { db, service, id } = await oneOrder(SENA);

    await expect(service.remove(id)).rejects.toThrow(ConflictException);
    await service.changeStatus(id, { status: 'cancelled' });
    await expect(service.remove(id)).rejects.toThrow(ConflictException);
    expect(db.productionOrder).toHaveLength(1);
  });
});

type Run = (service: ProductionOrderService, id: string) => Promise<unknown>;

/** Cada operación que cambia una orden y su primera escritura. */
const OPERATIONS: [string, Run, string][] = [
  [
    'cambiar de etapa',
    (s, id) => s.changeStatus(id, { status: 'cutting' }),
    'productionOrderEvent.create',
  ],
  ['deshacer', (s, id) => s.undoStatus(id), 'productionOrderEvent.delete'],
  [
    'cobrar',
    (s, id) => s.addPayment(id, { amount: 1, paidAt: '2027-01-10', method: 'cash' }),
    'productionPayment.create',
  ],
  ['borrar un pago', (s, id) => s.removePayment(id, 'pago'), 'productionPayment.delete'],
  ['editar', (s, id) => s.update(id, { note: 'x' }), 'productionOrder.update'],
  ['borrar', (s, id) => s.remove(id), 'productionOrder.delete'],
];

describe('ProductionOrderService: bloqueo y 404', () => {
  it.each(OPERATIONS)('%s bloquea el proyecto y relee antes de escribir', async (name, run, op) => {
    const { db, calls, service, id } = await oneOrder();
    if (name === 'deshacer') await service.changeStatus(id, { status: 'cutting' });
    if (name === 'borrar') await service.changeStatus(id, { status: 'cancelled' });
    if (name === 'borrar un pago') {
      db.productionPayment.push({
        id: 'pago',
        orderId: id,
        amount: new Prisma.Decimal(1),
        paidAt: new Date('2027-01-10'),
      });
    }
    calls.length = 0;

    await run(service, id);

    const lock = calls.findIndex((c) => c.startsWith('$queryRaw') && c.includes('FOR UPDATE'));
    const write = calls.indexOf(op);
    const read = calls.indexOf('productionOrder.findUnique', lock);
    expect(lock).toBeGreaterThan(-1);
    expect(read).toBeGreaterThan(lock);
    expect(read).toBeLessThan(write);
  });

  it.each(OPERATIONS)('%s responde 404 con una orden inexistente', async (_name, run) => {
    const { service } = setup();
    await expect(run(service, 'no')).rejects.toThrow(NotFoundException);
  });
});
