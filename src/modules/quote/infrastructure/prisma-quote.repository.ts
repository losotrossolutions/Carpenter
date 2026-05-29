import { Injectable } from '@nestjs/common';
import { Prisma, Quote } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateQuoteData,
  QuoteRepository,
  UpdateQuoteData,
} from '../domain/quote.repository';

@Injectable()
export class PrismaQuoteRepository extends QuoteRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateQuoteData): Promise<Quote> {
    return this.prisma.quote.create({ data });
  }

  findAll(): Promise<Quote[]> {
    return this.prisma.quote.findMany({ orderBy: { id: 'asc' } });
  }

  findById(id: string): Promise<Quote | null> {
    return this.prisma.quote.findUnique({ where: { id } });
  }

  findByProjectId(projectId: string): Promise<Quote | null> {
    return this.prisma.quote.findUnique({ where: { projectId } });
  }

  upsertByProjectId(projectId: string, totalPrice: Prisma.Decimal): Promise<Quote> {
    return this.prisma.quote.upsert({
      where: { projectId },
      create: { projectId, totalPrice },
      update: { totalPrice },
    });
  }

  update(id: string, data: UpdateQuoteData): Promise<Quote> {
    return this.prisma.quote.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.quote.delete({ where: { id } });
  }
}
