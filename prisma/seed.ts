import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const MATERIALS = [
  { code: 'melamine-white', name: 'Melamina blanca', color: '#f5f5f0', price: 24000 },
  { code: 'melamine-black', name: 'Melamina negra', color: '#1c1917', price: 27000 },
  { code: 'wood-oak', name: 'Roble', color: '#c4a574', price: 52000 },
  { code: 'wood-walnut', name: 'Nogal', color: '#5c4033', price: 64000 },
  { code: 'hdf-white-3', name: 'Fibrofácil blanco 3 mm', color: '#fafaf9', price: 9000, thickness: 0.003 },
];

async function main(): Promise<void> {
  for (const material of MATERIALS) {
    const { code, ...data } = material;
    await prisma.material.upsert({
      where: { code },
      update: data,
      create: { code, ...data },
    });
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
