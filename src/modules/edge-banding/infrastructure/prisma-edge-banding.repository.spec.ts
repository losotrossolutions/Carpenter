import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { PrismaEdgeBandingRepository } from './prisma-edge-banding.repository';

const row = (price: number) => ({
  id: 'e1',
  name: 'Canto',
  pricePerMeter: new Prisma.Decimal(price),
});

function setup(oldPrice: number, newPrice: number) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    edgeBanding: {
      findUniqueOrThrow: jest.fn().mockResolvedValue(row(oldPrice)),
      update: jest.fn().mockResolvedValue(row(newPrice)),
    },
    priceChange: { create: jest.fn() },
  };
  const prisma = {
    edgeBanding: {
      create: jest.fn().mockResolvedValue(row(newPrice)),
      update: jest.fn().mockResolvedValue(row(newPrice)),
    },
    priceChange: { create: jest.fn() },
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const repository = new PrismaEdgeBandingRepository(prisma as unknown as PrismaService);
  return { repository, prisma, tx };
}

describe('PrismaEdgeBandingRepository: historial de precios', () => {
  it('registra un PriceChange sin ajuste, en la misma transacción, si cambia el precio', async () => {
    const { repository, prisma, tx } = setup(10, 12);

    await repository.update('e1', { pricePerMeter: 12 });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.edgeBanding.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { pricePerMeter: 12 },
    });
    expect(tx.priceChange.create).toHaveBeenCalledWith({
      data: {
        entity: 'edgeBanding',
        entityId: 'e1',
        oldPrice: new Prisma.Decimal(10),
        newPrice: new Prisma.Decimal(12),
      },
    });
    expect(prisma.priceChange.create).not.toHaveBeenCalled();
  });

  it('no registra nada si el precio es el mismo', async () => {
    const { repository, tx } = setup(10, 10);

    await repository.update('e1', { pricePerMeter: 10 });

    expect(tx.edgeBanding.update).toHaveBeenCalled();
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });

  it('no registra nada si no viene el precio', async () => {
    const { repository, tx } = setup(10, 10);

    await repository.update('e1', { name: 'Otro' });

    expect(tx.edgeBanding.update).toHaveBeenCalled();
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });

  it('no registra nada en el alta', async () => {
    const { repository, prisma, tx } = setup(10, 10);

    await repository.create({ name: 'Canto', pricePerMeter: 10 } as never);

    expect(prisma.priceChange.create).not.toHaveBeenCalled();
    expect(tx.priceChange.create).not.toHaveBeenCalled();
  });
});

describe('PrismaEdgeBandingRepository: stock', () => {
  it('cambiar solo el stock no registra un PriceChange', async () => {
    const { repository, prisma, tx } = setup(10, 10);

    await repository.update('e1', { stockMeters: 40 });

    expect(tx.edgeBanding.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { stockMeters: 40 },
    });
    expect(tx.priceChange.create).not.toHaveBeenCalled();
    expect(prisma.priceChange.create).not.toHaveBeenCalled();
  });
});
