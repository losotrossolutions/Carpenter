import { Prisma, Quote } from '@prisma/client';

export type CreateQuoteData = {
  projectId: string;
  totalPrice: Prisma.Decimal | number | string;
};

export type UpdateQuoteData = {
  projectId?: string;
  totalPrice?: Prisma.Decimal | number | string;
};

export abstract class QuoteRepository {
  abstract create(data: CreateQuoteData): Promise<Quote>;
  abstract findAll(): Promise<Quote[]>;
  abstract findById(id: string): Promise<Quote | null>;
  abstract findByProjectId(projectId: string): Promise<Quote | null>;
  abstract upsertByProjectId(projectId: string, totalPrice: Prisma.Decimal): Promise<Quote>;
  abstract update(id: string, data: UpdateQuoteData): Promise<Quote>;
  abstract delete(id: string): Promise<void>;
}
