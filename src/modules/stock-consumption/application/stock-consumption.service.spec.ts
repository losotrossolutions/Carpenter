import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ORDER_CATALOG, referenceModules } from '@core/purchaseOrder.fixture';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { buildProjectLayout, ProjectLayoutRows } from '../../furniture/domain/project-layout';
import { CreateStockConsumptionDto } from '../dto/create-stock-consumption.dto';
import { PrismaStockConsumptionRepository } from '../infrastructure/prisma-stock-consumption.repository';
import { StockConsumptionService } from './stock-consumption.service';

type Row = Record<string, unknown> & { id: string };

const PROJECT_ID = 'p1';

/** Base de datos en memoria con el proyecto y el depósito de referencia de la spec 011. */
function database() {
  return {
    project: [
      {
        id: PROJECT_ID,
        name: 'Cocina',
        sawKerfM: 0.004,
        boardTrimM: 0.01,
        useStock: true,
        stockConsumption: null,
      },
    ] as Row[],
    furniture: referenceModules().map((m) => ({
      ...m,
      projectId: PROJECT_ID,
      name: null,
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
      stockSheets: b.id === 'mel' ? 1 : 0,
    })) as Row[],
    edgeBanding: ORDER_CATALOG.edges.map((e) => ({ ...e, stockMeters: 40 })) as unknown as Row[],
    hardware: ORDER_CATALOG.hardware.map((h) => ({
      ...h,
      drilling: null,
      stockQty: h.id === 'bisagra' ? 5 : h.id === 'corredera-500' ? 1 : 0,
    })) as unknown as Row[],
    offcut: [
      {
        id: 'r900',
        materialId: 'mel',
        lengthM: 0.9,
        widthM: 0.6,
        qty: 2,
        note: 'Estante',
        sourceProjectId: 'otro',
      },
      {
        id: 'r1200',
        materialId: 'mel',
        lengthM: 1.2,
        widthM: 0.8,
        qty: 1,
        note: null,
        sourceProjectId: null,
      },
    ] as Row[],
  };
}

type Database = ReturnType<typeof database>;

/** Cliente Prisma falso: la transacción restaura los datos si falla. */
function fakePrisma(db: Database) {
  const writes: string[] = [];
  const matches = (row: Row, where: Record<string, unknown> = {}) =>
    Object.entries(where).every(([key, value]) => row[key] === value);
  const table = (name: keyof Database) => ({
    findMany: async (args?: { where?: Record<string, unknown> }) =>
      structuredClone(db[name].filter((r) => matches(r, args?.where))),
    findUnique: async ({ where }: { where: Record<string, unknown> }) =>
      structuredClone(db[name].find((r) => matches(r, where)) ?? null),
    create: async ({ data }: { data: Row }) => {
      writes.push(name);
      db[name].push({ ...data });
      return { ...data };
    },
    update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      writes.push(name);
      const row = db[name].find((r) => r.id === where.id)!;
      for (const [key, value] of Object.entries(data)) {
        row[key] = value === Prisma.DbNull ? null : structuredClone(value);
      }
      return structuredClone(row);
    },
    updateMany: async ({ where, data }: { where: Record<string, unknown>; data: object }) => {
      writes.push(name);
      const rows = db[name].filter((r) => matches(r, where));
      rows.forEach((r) => Object.assign(r, data));
      return { count: rows.length };
    },
    deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
      writes.push(name);
      const gone = db[name].filter((r) => matches(r, where));
      db[name].splice(0, db[name].length, ...db[name].filter((r) => !gone.includes(r)));
      return { count: gone.length };
    },
  });
  const client = {
    project: table('project'),
    furniture: table('furniture'),
    material: table('material'),
    edgeBanding: table('edgeBanding'),
    hardware: table('hardware'),
    offcut: table('offcut'),
    $queryRaw: jest.fn().mockResolvedValue([]),
  };
  const prisma = {
    $transaction: async (fn: (tx: typeof client) => Promise<unknown>) => {
      const before = structuredClone(db);
      try {
        return await fn(client);
      } catch (e) {
        Object.assign(db, before);
        throw e;
      }
    },
  };
  return { prisma, client, writes };
}

function setup() {
  const db = database();
  const { prisma, client, writes } = fakePrisma(db);
  const repository = new PrismaStockConsumptionRepository(prisma as unknown as PrismaService);
  return { db, client, writes, service: new StockConsumptionService(repository) };
}

/** Plan de corte del proyecto como lo arman los GET. */
function layoutOf(db: Database) {
  return buildProjectLayout({
    project: db.project[0],
    furniture: db.furniture,
    materials: db.material,
    edgeBandings: db.edgeBanding,
    hardware: db.hardware,
    offcuts: db.offcut,
  } as unknown as ProjectLayoutRows).layout;
}

/** Cantidades del depósito. */
function stockOf(db: Database) {
  return {
    sheets: Object.fromEntries(db.material.map((m) => [m.id, m.stockSheets])),
    meters: Object.fromEntries(db.edgeBanding.map((e) => [e.id, e.stockMeters])),
    hardware: Object.fromEntries(
      db.hardware.filter((h) => h.stockQty !== 0).map((h) => [h.id, h.stockQty]),
    ),
    offcuts: [...db.offcut].sort((a, b) => a.id.localeCompare(b.id)),
  };
}

const SOBRANTE = { materialId: 'mel', lengthM: 1.011, widthM: 1.063 };

describe('StockConsumptionService: descontar y deshacer', () => {
  it('descuenta lo que usa el plan, bloqueando el proyecto, y el plan queda fijo', async () => {
    const { db, client, service } = setup();
    const antes = layoutOf(db);

    const { consumption, createdOffcuts } = await service.consume(PROJECT_ID, { remnants: [] });

    expect(client.$queryRaw).toHaveBeenCalled();
    expect(createdOffcuts).toEqual([]);
    expect(stockOf(db)).toEqual({
      sheets: { hdf: 0, mel: 0 },
      meters: { pvc2: 7.356 },
      hardware: {},
      offcuts: [],
    });
    expect(db.project[0].stockConsumption).toEqual(consumption);
    expect(consumption.edges).toEqual({ pvc2: 32.644 });
    expect(consumption.hardware).toEqual({ bisagra: 5, 'corredera-500': 1 });
    expect(consumption.planKey).toMatch(/^[0-9a-f]{8}$/);

    db.offcut.push({ id: 'nuevo', materialId: 'mel', lengthM: 2, widthM: 1, qty: 5 });
    expect(layoutOf(db)).toEqual(antes);
  });

  it('guarda el sobrante elegido como retazo del proyecto', async () => {
    const { db, service } = setup();

    const { consumption, createdOffcuts } = await service.consume(PROJECT_ID, {
      remnants: [SOBRANTE],
    });

    const retazo = { ...SOBRANTE, qty: 1, sourceProjectId: PROJECT_ID };
    expect(createdOffcuts).toEqual([expect.objectContaining(retazo)]);
    expect(db.offcut).toEqual([expect.objectContaining(retazo)]);
    expect(consumption.createdOffcuts).toEqual([
      { ...SOBRANTE, qty: 1, offcutId: createdOffcuts[0].id },
    ]);
  });

  it('responde 404 con un proyecto inexistente', async () => {
    const { service } = setup();
    await expect(service.consume('otro', { remnants: [] })).rejects.toThrow(NotFoundException);
    await expect(service.undo('otro')).rejects.toThrow(NotFoundException);
  });

  it.each([
    ['sin useStock', (db: Database) => (db.project[0].useStock = false), BadRequestException],
    ['sin muebles', (db: Database) => db.furniture.splice(0), BadRequestException],
    [
      'con un descuento hecho',
      (db: Database) => (db.project[0].stockConsumption = { stock: {} }),
      ConflictException,
    ],
  ])('no descuenta %s', async (_, preparar, error) => {
    const { db, writes, service } = setup();
    preparar(db);
    await expect(service.consume(PROJECT_ID, { remnants: [] })).rejects.toThrow(error);
    expect(writes).toEqual([]);
  });

  it('responde 409 sin cambiar nada si el sobrante no está en el plan', async () => {
    const { writes, service } = setup();
    await expect(
      service.consume(PROJECT_ID, { remnants: [{ ...SOBRANTE, lengthM: 1.5 }] }),
    ).rejects.toThrow(ConflictException);
    expect(writes).toEqual([]);
  });

  it('deshacer devuelve el stock inicial', async () => {
    const { db, service } = setup();
    const inicial = stockOf(db);
    await service.consume(PROJECT_ID, { remnants: [SOBRANTE] });

    const { restored, skipped } = await service.undo(PROJECT_ID);

    expect(skipped).toEqual([]);
    expect(restored).toEqual(
      expect.arrayContaining([
        { kind: 'material', id: 'mel' },
        { kind: 'offcut', id: 'r900' },
      ]),
    );
    expect(stockOf(db)).toEqual(inicial);
    expect(db.project[0].stockConsumption).toBeNull();
  });

  it.each([
    ['usado', (db: Database) => (db.offcut[0].qty = 0), 'changed'],
    ['borrado', (db: Database) => db.offcut.splice(0), 'deleted'],
  ])('deshacer saltea el retazo creado ya %s y devuelve el resto', async (_, tocar, reason) => {
    const { db, service } = setup();
    const { createdOffcuts } = await service.consume(PROJECT_ID, { remnants: [SOBRANTE] });
    tocar(db);

    const { skipped } = await service.undo(PROJECT_ID);

    expect(skipped).toEqual([{ kind: 'offcut', id: createdOffcuts[0].id, reason }]);
    expect(stockOf(db)).toMatchObject({ sheets: { mel: 1 }, meters: { pvc2: 40 } });
    expect(db.offcut.map((o) => o.id)).toEqual(expect.arrayContaining(['r900', 'r1200']));
  });

  it('responde 409 al deshacer sin descuento', async () => {
    const { writes, service } = setup();
    await expect(service.undo(PROJECT_ID)).rejects.toThrow(ConflictException);
    expect(writes).toEqual([]);
  });

  it('valida el cuerpo: sobrantes obligatorios, con material y medidas', () => {
    const errors = (body: object) =>
      validateSync(plainToInstance(CreateStockConsumptionDto, body), {
        whitelist: true,
        forbidNonWhitelisted: true,
      }).length;
    const id = '6f1c1d0e-8a53-4a7b-9a39-0a4b7a0c5f11';
    expect(errors({ remnants: [] })).toBe(0);
    expect(errors({ remnants: [{ materialId: id, lengthM: 1, widthM: 0.5 }] })).toBe(0);
    expect(errors({})).toBeGreaterThan(0);
    expect(errors({ remnants: [{ materialId: 'x', lengthM: 1, widthM: 0.5 }] })).toBeGreaterThan(0);
    expect(errors({ remnants: [{ materialId: id, lengthM: 0, widthM: 0.5 }] })).toBeGreaterThan(0);
  });
});
