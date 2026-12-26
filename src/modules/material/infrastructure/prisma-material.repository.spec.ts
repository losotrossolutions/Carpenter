import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { PrismaMaterialRepository } from './prisma-material.repository';

const row = (price: number) => ({ id: 'm1', name: 'Melamina', price: new Prisma.Decimal(price) });

function setup(oldPrice: number, newPrice: number) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    material: {
      findUniqueOrThrow: jest.fn().mockResolvedValue(row(oldPrice)),
      update: jest.fn().mockResolvedValue(row(newPrice)),
    },
    priceChange: { create: jest.fn() },
  };
  const prisma = {
    material: {
      create: jest.fn().mockResolvedValue(row(newPrice)),
      update: jest.fn().mockResolvedValue(row(newPrice)),
    },
    priceChange: { create: jest.fn() },
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const repository = new PrismaMaterialRepository(prisma as unknown as PrismaService);
  return { repository, prisma, tx };
}

describe('PrismaMaterialRepository: historial de precios', () => {
  it('registra un PriceChange sin ajuste, en la misma transacción, si cambia el precio', async () => {
    const { repository, prisma, tx } = setup(100, 120);

    await repository.update('m1', { price: 120 });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.material.update).toHaveBeenCalledWith({ where: { id: 'm1' }, data: { price: 120 } });
    expect(tx.priceChange.create).toHaveBeenCalledWith({
      data: {
        entity: 'material',
        entityId: 'm1',
        oldPrice: new Prisma.Decimal(100),
        newPrice: new Prisma.Decimal(120),
      },
    });
    expect(prisma.priceChange.create).not.toHaveBeenCalled();
  });

  it('bloquea la fila antes de leer el precio anterior', async () => {
    const { repository, tx } = setup(100, 120);

    await repository.update('m1', { price: 120 });

    const [sql, id] = tx.$queryRaw.mock.calls[0];
    expect(sql.join('?')).toContain('FOR UPDATE');
    expect(id).toBe('m1');
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.material.findUniqueOrThrow.mock.invocationCallOrder[0],
    );
  });

  it('no registra nada si el precio es el mismo', async () => {
    const { repository, tx } = setup(100, 100);

    await repository.update('m1', { price: 100 });

    expect(tx.material.update).toHaveBeenCalled();
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });

  it('no registra nada si no viene el precio', async () => {
    const { repository, tx } = setup(100, 100);

    await repository.update('m1', { name: 'Otra' });

    expect(tx.material.update).toHaveBeenCalled();
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });

  it('no registra nada en el alta', async () => {
    const { repository, prisma, tx } = setup(100, 100);

    await repository.create({ name: 'Melamina', price: 100 } as never);

    expect(prisma.priceChange.create).not.toHaveBeenCalled();
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });
});

describe('PrismaMaterialRepository: stock', () => {
  it('cambiar solo el stock no registra un PriceChange', async () => {
    const { repository, prisma, tx } = setup(100, 100);

    await repository.update('m1', { stockSheets: 4 });

    expect(tx.material.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { stockSheets: 4 },
    });
    expect(tx.priceChange.create).not.toHaveBeenCalled();
    expect(prisma.priceChange.create).not.toHaveBeenCalled();
  });
});
