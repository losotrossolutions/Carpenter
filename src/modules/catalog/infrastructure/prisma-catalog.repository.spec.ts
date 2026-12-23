import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { PrismaCatalogRepository } from './prisma-catalog.repository';

const dec = (v: number | string) => new Prisma.Decimal(v);

const DATA = {
  percent: 10,
  roundTo: 10,
  targets: { materials: 'all' as const, edgeBandings: ['e1'], hardware: ['h1'] },
  changes: [
    { entity: 'material' as const, entityId: 'm1', name: 'M', oldPrice: dec(100), newPrice: dec(110) },
    {
      entity: 'edgeBanding' as const,
      entityId: 'e1',
      name: 'E',
      oldPrice: dec(200),
      newPrice: dec(220),
    },
    { entity: 'hardware' as const, entityId: 'h1', name: 'H', oldPrice: dec(300), newPrice: dec(330) },
  ],
};

function table() {
  return {
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    findMany: jest.fn().mockResolvedValue([]),
  };
}

function setup() {
  const tx = {
    material: table(),
    edgeBanding: table(),
    hardware: table(),
    priceAdjustment: { create: jest.fn().mockResolvedValue({ id: 'a1' }) },
    priceChange: { createMany: jest.fn() },
  };
  // Los clientes de fuera de la transacción: no deben escribir nada.
  const prisma = {
    material: table(),
    edgeBanding: table(),
    hardware: table(),
    priceAdjustment: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    priceChange: { createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    $queryRaw: jest.fn(),
  };
  const repository = new PrismaCatalogRepository(prisma as unknown as PrismaService);
  return { repository, prisma, tx };
}

describe('PrismaCatalogRepository: applyAdjustment', () => {
  it('actualiza los precios y crea el ajuste y los cambios en una sola transacción', async () => {
    const { repository, prisma, tx } = setup();

    await expect(repository.applyAdjustment(DATA)).resolves.toEqual({ id: 'a1' });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.material.updateMany).toHaveBeenCalledWith({
      where: { id: 'm1', price: dec(100) },
      data: { price: dec(110) },
    });
    expect(tx.edgeBanding.updateMany).toHaveBeenCalledWith({
      where: { id: 'e1', pricePerMeter: dec(200) },
      data: { pricePerMeter: dec(220) },
    });
    expect(tx.hardware.updateMany).toHaveBeenCalledWith({
      where: { id: 'h1', price: dec(300) },
      data: { price: dec(330) },
    });
    expect(tx.priceAdjustment.create).toHaveBeenCalledWith({
      data: { percent: 10, roundTo: 10, targets: DATA.targets },
    });
    expect(tx.priceChange.createMany).toHaveBeenCalledWith({
      data: DATA.changes.map(({ entity, entityId, oldPrice, newPrice }) => ({
        entity,
        entityId,
        oldPrice,
        newPrice,
        adjustmentId: 'a1',
      })),
    });
    expect(prisma.material.updateMany).not.toHaveBeenCalled();
    expect(prisma.priceAdjustment.create).not.toHaveBeenCalled();
  });

  it('rechaza si falla una actualización, sin crear el ajuste', async () => {
    const { repository, tx } = setup();
    tx.edgeBanding.updateMany.mockRejectedValue(new Error('boom'));

    await expect(repository.applyAdjustment(DATA)).rejects.toThrow('boom');

    expect(tx.priceAdjustment.create).not.toHaveBeenCalled();
    expect(tx.priceChange.createMany).not.toHaveBeenCalled();
  });

  it('rechaza con 409 si el precio de un ítem cambió desde que se calculó', async () => {
    const { repository, tx } = setup();
    tx.hardware.updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.applyAdjustment(DATA)).rejects.toBeInstanceOf(ConflictException);

    expect(tx.priceAdjustment.create).not.toHaveBeenCalled();
  });
});

describe('PrismaCatalogRepository: lecturas', () => {
  it('busca solo los catálogos del alcance, con su precio', async () => {
    const { repository, prisma } = setup();
    prisma.edgeBanding.findMany.mockResolvedValue([
      { id: 'e1', name: 'PVC', pricePerMeter: dec(450) },
    ]);

    const items = await repository.findItems({ edgeBandings: ['e1'], hardware: 'all' });

    expect(items).toEqual([{ entity: 'edgeBanding', entityId: 'e1', name: 'PVC', price: dec(450) }]);
    expect(prisma.material.findMany).not.toHaveBeenCalled();
    expect(prisma.edgeBanding.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ['e1'] } } }),
    );
    expect(prisma.hardware.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: undefined }),
    );
  });

  it('lista los ajustes del más nuevo al más viejo, contando los cambios que no son deshacer', async () => {
    const { repository, prisma } = setup();

    await repository.findAdjustments(50);

    expect(prisma.priceAdjustment.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { _count: { select: { changes: { where: { isUndo: false } } } } },
    });
  });

  it('lee el historial de un ítem del más nuevo al más viejo', async () => {
    const { repository, prisma } = setup();

    await repository.findPriceChanges('hardware', 'h1', 50);

    expect(prisma.priceChange.findMany).toHaveBeenCalledWith({
      where: { entity: 'hardware', entityId: 'h1' },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  });

  it('lee el último cambio de cada ítem con DISTINCT ON y no con findMany', async () => {
    const { repository, prisma } = setup();
    const rows = [{ id: 'c1', entity: 'material', entityId: 'm1' }];
    prisma.$queryRaw.mockResolvedValue(rows);

    await expect(repository.findLatestPriceChanges()).resolves.toEqual(rows);

    const [query] = prisma.$queryRaw.mock.calls[0];
    expect(query.sql).toContain('DISTINCT ON ("entity", "entityId")');
    expect(query.sql).toContain('ORDER BY "entity", "entityId", "createdAt" DESC, "id" DESC');
    expect(prisma.priceChange.findMany).not.toHaveBeenCalled();
  });
});

describe('PrismaCatalogRepository: undoAdjustment', () => {
  function undoSetup() {
    const base = setup();
    const tx = {
      ...base.tx,
      priceAdjustment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      priceChange: {
        createMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue([
          { entity: 'material', entityId: 'm1', oldPrice: dec(100), newPrice: dec(110) },
          { entity: 'hardware', entityId: 'h1', oldPrice: dec(300), newPrice: dec(330) },
        ]),
      },
    };
    tx.material.findMany.mockResolvedValue([{ id: 'm1', name: 'M', price: dec(110) }]);
    tx.hardware.findMany.mockResolvedValue([{ id: 'h1', name: 'H', price: dec(350) }]);
    base.prisma.$transaction.mockImplementation(async (fn: (client: never) => unknown) =>
      fn(tx as never),
    );
    return { ...base, tx };
  }

  it('restaura lo no tocado, registra los cambios con isUndo y marca undoneAt', async () => {
    const { repository, prisma, tx } = undoSetup();

    const result = await repository.undoAdjustment('a1');

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.priceAdjustment.updateMany).toHaveBeenCalledWith({
      where: { id: 'a1', undoneAt: null },
      data: { undoneAt: expect.any(Date) },
    });
    expect(tx.priceChange.findMany).toHaveBeenCalledWith({
      where: { adjustmentId: 'a1', isUndo: false },
    });
    expect(tx.material.updateMany).toHaveBeenCalledWith({
      where: { id: 'm1', price: dec(110) },
      data: { price: dec(100) },
    });
    expect(tx.hardware.updateMany).not.toHaveBeenCalled();
    expect(tx.priceChange.createMany).toHaveBeenCalledWith({
      data: [
        {
          entity: 'material',
          entityId: 'm1',
          oldPrice: dec(110),
          newPrice: dec(100),
          adjustmentId: 'a1',
          isUndo: true,
        },
      ],
    });
    expect(result?.restored.map((c) => c.entityId)).toEqual(['m1']);
    expect(result?.skipped).toEqual([
      { entity: 'hardware', entityId: 'h1', name: 'H', reason: 'changed' },
    ]);
  });

  it('devuelve null sin tocar nada si ya estaba deshecho', async () => {
    const { repository, tx } = undoSetup();
    tx.priceAdjustment.updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.undoAdjustment('a1')).resolves.toBeNull();

    expect(tx.material.updateMany).not.toHaveBeenCalled();
    expect(tx.priceChange.createMany).not.toHaveBeenCalled();
  });
});
