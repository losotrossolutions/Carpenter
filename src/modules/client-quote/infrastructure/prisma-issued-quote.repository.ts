import { Injectable } from '@nestjs/common';
import { IssuedQuote } from '@prisma/client';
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

  async voidIfActive(id: string): Promise<IssuedQuote | null> {
    const { count } = await this.prisma.issuedQuote.updateMany({
      where: { id, voidedAt: null },
      data: { voidedAt: new Date() },
    });
    return count === 0 ? null : this.findById(id);
  }
}
