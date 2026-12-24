import { PrismaClient } from '@prisma/client';
import { backfillPinDefaults } from '../src/modules/furniture/application/backfill-pin-defaults';

const prisma = new PrismaClient();

/** Fija en cada mueble guardado la trasera y los herrajes que resuelve el catálogo actual. */
async function main(): Promise<void> {
  const { total, updated, skipped } = await backfillPinDefaults(prisma);
  console.log(`Backfill: ${updated} de ${total} muebles actualizados.`);
  if (skipped > 0) {
    console.log(`${skipped} cambiaron mientras corría y no se tocaron: volvé a ejecutarlo.`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
