import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { PrismaStockConsumptionRepository } from './prisma-stock-consumption.repository';

describe('PrismaStockConsumptionRepository: descontar', () => {
  it('si el stock cambió desde que se leyó, falla dentro de la transacción y no guarda la foto', async () => {
    const empty = { findMany: jest.fn().mockResolvedValue([]) };
    const tx = {
      $queryRaw: jest.fn(),
      project: { findUnique: jest.fn().mockResolvedValue({ id: 'p1' }), update: jest.fn() },
      furniture: empty,
      material: {
        findMany: jest.fn().mockResolvedValue([{ id: 'm1', stockSheets: 2 }]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      edgeBanding: empty,
      hardware: empty,
      offcut: empty,
    };
    const prisma = {
      $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    };
    const repository = new PrismaStockConsumptionRepository(prisma as unknown as PrismaService);

    await expect(
      repository.consume('p1', () => ({
        remaining: { materials: { m1: { sheets: 1, offcuts: [] } }, edges: {}, hardware: {} },
        createOffcuts: [],
        consumption: {
          consumedAt: '',
          stock: {},
          edges: {},
          hardware: {},
          createdOffcuts: [],
        },
      })),
    ).rejects.toThrow(ConflictException);

    expect(tx.material.updateMany).toHaveBeenCalledWith({
      where: { id: 'm1', stockSheets: 2 },
      data: { stockSheets: 1 },
    });
    expect(tx.project.update).not.toHaveBeenCalled();
  });
});
