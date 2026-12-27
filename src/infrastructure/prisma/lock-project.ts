import { Prisma } from '@prisma/client';

/** Options of the transactions that lock a project: they can wait for another one to finish. */
export const PROJECT_TRANSACTION_OPTIONS = { timeout: 30_000 };

/** Locks the project row until the transaction ends and reads it. */
export async function lockProject(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Project" WHERE "id" = ${id} FOR UPDATE`);
  return tx.project.findUnique({ where: { id } });
}
