import { IssuedQuote, Prisma } from '@prisma/client';

export type CreateIssuedQuoteData = {
  projectId: string;
  issuedAt: Date;
  validUntil: Date;
  total: Prisma.Decimal;
  /** Document without number: the repository writes the generated one into it. */
  document: Prisma.InputJsonObject;
};

/** Issued quote without the frozen document (it carries the logo); read it with findById. */
export type IssuedQuoteSummary = Omit<IssuedQuote, 'document'>;

export abstract class IssuedQuoteRepository {
  /** Creates the row and, in the same transaction, writes its number into the document. */
  abstract create(data: CreateIssuedQuoteData): Promise<IssuedQuote>;
  /** Ordered by number, descending; without the document. */
  abstract findAllByProject(projectId: string): Promise<IssuedQuoteSummary[]>;
  abstract findById(id: string): Promise<IssuedQuote | null>;
  /**
   * Sets voidedAt only if it is still null, with the project row locked. 'blocked' when a
   * production order that is not cancelled uses the quote; null when there was nothing to void.
   */
  abstract voidIfActive(id: string): Promise<IssuedQuote | 'blocked' | null>;
}
