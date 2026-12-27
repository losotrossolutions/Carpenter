import { Injectable } from '@nestjs/common';
import { IssuedQuote } from '@prisma/client';
import {
  lockProject,
  PROJECT_TRANSACTION_OPTIONS,
} from '../../../infrastructure/prisma/lock-project';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateIssuedQuoteData,
  IssuedQuoteRepository,
  IssuedQuoteSummary,
} from '../domain/issued-quote.repository';

@Injectable()
export class PrismaIssuedQuoteRepository extends IssuedQuoteRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateIssuedQuoteData): Promise<IssuedQuote> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.issuedQuote.create({
        data: {
          projectId: data.projectId,
          issuedAt: data.issuedAt,
          validUntil: data.validUntil,
          total: data.total,
          document: data.document,
        },
      });
      return tx.issuedQuote.update({
        where: { id: created.id },
        data: {
          document: {
            ...data.document,
            number: created.number,
            issuedAt: created.issuedAt.toISOString(),
          },
        },
      });
    });
  }

  findAllByProject(projectId: string): Promise<IssuedQuoteSummary[]> {
    return this.prisma.issuedQuote.findMany({
      where: { projectId },
      omit: { document: true },
      orderBy: { number: 'desc' },
    });
  }

  findById(id: string): Promise<IssuedQuote | null> {
    return this.prisma.issuedQuote.findUnique({ where: { id } });
  }

  voidIfActive(id: string): Promise<IssuedQuote | 'blocked' | null> {
    return this.prisma.$transaction(async (tx) => {
      const where = { id };
      // Only to know which project to lock: orders are read once it is locked.
      const found = await tx.issuedQuote.findUnique({ where });
      if (!found) return null;
      await lockProject(tx, found.projectId);
      const order = await tx.productionOrder.findFirst({
        where: { issuedQuoteId: id, status: { not: 'cancelled' } },
      });
      if (order) return 'blocked';
      const { count } = await tx.issuedQuote.updateMany({
        where: { id, voidedAt: null },
        data: { voidedAt: new Date() },
      });
      return count === 0 ? null : tx.issuedQuote.findUnique({ where });
    }, PROJECT_TRANSACTION_OPTIONS);
  }
}
