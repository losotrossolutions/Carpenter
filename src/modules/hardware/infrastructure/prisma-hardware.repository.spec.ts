import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { PrismaHardwareRepository } from './prisma-hardware.repository';

const row = (price: number) => ({ id: 'h1', name: 'Bisagra', price: new Prisma.Decimal(price) });

function setup(oldPrice: number, newPrice: number) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    hardware: {
      findUniqueOrThrow: jest.fn().mockResolvedValue(row(oldPrice)),
      update: jest.fn().mockResolvedValue(row(newPrice)),
    },
    priceChange: { create: jest.fn() },
  };
  const prisma = {
    hardware: {
      create: jest.fn().mockResolvedValue(row(newPrice)),
      update: jest.fn().mockResolvedValue(row(newPrice)),
    },
    priceChange: { create: jest.fn() },
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const repository = new PrismaHardwareRepository(prisma as unknown as PrismaService);
  return { repository, prisma, tx };
}

describe('PrismaHardwareRepository: historial de precios', () => {
  it('registra un PriceChange sin ajuste, en la misma transacción, si cambia el precio', async () => {
    const { repository, prisma, tx } = setup(500, 550.5);

    await repository.update('h1', { price: 550.5 });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.hardware.update).toHaveBeenCalledWith({
      where: { id: 'h1' },
      data: { price: 550.5 },
    });
    expect(tx.priceChange.create).toHaveBeenCalledWith({
      data: {
        entity: 'hardware',
        entityId: 'h1',
        oldPrice: new Prisma.Decimal(500),
        newPrice: new Prisma.Decimal(550.5),
      },
    });
    expect(prisma.priceChange.create).not.toHaveBeenCalled();
  });

  it('no registra nada si el precio es el mismo', async () => {
    const { repository, tx } = setup(500, 500);

    await repository.update('h1', { price: 500 });

    expect(tx.hardware.update).toHaveBeenCalled();
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });

  it('no registra nada si no viene el precio', async () => {
    const { repository, tx } = setup(500, 500);

    await repository.update('h1', { name: 'Otra' });

    expect(tx.hardware.update).toHaveBeenCalled();
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });

  it('no registra nada en el alta', async () => {
    const { repository, prisma, tx } = setup(500, 500);

    await repository.create({ name: 'Bisagra', price: 500 } as never);

    expect(prisma.priceChange.create).not.toHaveBeenCalled();
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });
});

describe('PrismaHardwareRepository: medidas de perforación', () => {
  const drilling = { plateSetbackM: 0.045 };

  it('cambiar drilling no registra un PriceChange', async () => {
    const { repository, prisma, tx } = setup(500, 500);

    await repository.update('h1', { drilling });

    expect(tx.hardware.update).toHaveBeenCalledWith({ where: { id: 'h1' }, data: { drilling } });
    expect(tx.priceChange.create).not.toHaveBeenCalled();
    expect(prisma.priceChange.create).not.toHaveBeenCalled();
  });

  it('escribe null como Prisma.DbNull en el alta y en el cambio', async () => {
    const { repository, prisma, tx } = setup(500, 500);

    await repository.update('h1', { drilling: null });
    await repository.create({ name: 'Bisagra', kind: 'hinge', price: 500, drilling: null });

    expect(tx.hardware.update.mock.calls[0][0].data.drilling).toBe(Prisma.DbNull);
    expect(prisma.hardware.create.mock.calls[0][0].data.drilling).toBe(Prisma.DbNull);
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });
});

describe('PrismaHardwareRepository: stock', () => {
  it('cambiar solo el stock no registra un PriceChange', async () => {
    const { repository, prisma, tx } = setup(500, 500);

    await repository.update('h1', { stockQty: 5 });

    expect(tx.hardware.update).toHaveBeenCalledWith({ where: { id: 'h1' }, data: { stockQty: 5 } });
    expect(tx.priceChange.create).not.toHaveBeenCalled();
    expect(prisma.priceChange.create).not.toHaveBeenCalled();
  });
});
