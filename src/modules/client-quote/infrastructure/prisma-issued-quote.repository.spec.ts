import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { PrismaIssuedQuoteRepository } from './prisma-issued-quote.repository';

function setup(orderStatuses: string[], voidedAt: Date | null = null) {
  const calls: string[] = [];
  const quote = { id: 'q1', projectId: 'p1', voidedAt };
  const issuedQuote = {
    findUnique: jest.fn(async () => ({ ...quote })),
    updateMany: jest.fn(async ({ data }: { data: { voidedAt: Date } }) => {
      calls.push('write');
      if (quote.voidedAt) return { count: 0 };
      quote.voidedAt = data.voidedAt;
      return { count: 1 };
    }),
  };
  const tx = {
    $queryRaw: jest.fn(async () => {
      calls.push('lock');
    }),
    project: { findUnique: jest.fn(async () => ({ id: 'p1' })) },
    issuedQuote,
    productionOrder: {
      findFirst: jest.fn(
        async ({ where }: { where: { issuedQuoteId: string; status: { not: string } } }) => {
          calls.push('orders');
          const status = orderStatuses.find((s) => s !== where.status.not);
          return where.issuedQuoteId === 'q1' && status ? { id: 'o1', status } : null;
        },
      ),
    },
  };
  const prisma = {
    issuedQuote,
    $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const repository = new PrismaIssuedQuoteRepository(prisma as unknown as PrismaService);
  return { repository, calls, issuedQuote };
}

describe('PrismaIssuedQuoteRepository: anular', () => {
  it('bloquea el proyecto antes de leer las órdenes y recién después escribe', async () => {
    const { repository, calls } = setup([]);
    await repository.voidIfActive('q1');
    expect(calls).toEqual(['lock', 'orders', 'write']);
  });

  it.each(['confirmed', 'delivered'])('con una orden en %s no escribe voidedAt', async (status) => {
    const { repository, issuedQuote } = setup(['cancelled', status]);
    await expect(repository.voidIfActive('q1')).resolves.toBe('blocked');
    expect(issuedQuote.updateMany).not.toHaveBeenCalled();
  });

  it('con la orden cancelada anula', async () => {
    const { repository, issuedQuote } = setup(['cancelled']);
    await expect(repository.voidIfActive('q1')).resolves.toEqual(
      expect.objectContaining({ voidedAt: expect.any(Date) }),
    );
    expect(issuedQuote.updateMany).toHaveBeenCalledWith({
      where: { id: 'q1', voidedAt: null },
      data: { voidedAt: expect.any(Date) },
    });
  });

  it('si ya estaba anulado no devuelve nada', async () => {
    const { repository } = setup([], new Date());
    await expect(repository.voidIfActive('q1')).resolves.toBeNull();
  });
});
