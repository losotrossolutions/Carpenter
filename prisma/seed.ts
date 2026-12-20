import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const MATERIALS = [
  { code: 'melamine-white', name: 'Melamina blanca', color: '#f5f5f0', price: 24000 },
  { code: 'melamine-black', name: 'Melamina negra', color: '#1c1917', price: 27000 },
  { code: 'wood-oak', name: 'Roble', color: '#c4a574', price: 52000 },
  { code: 'wood-walnut', name: 'Nogal', color: '#5c4033', price: 64000 },
  { code: 'hdf-white-3', name: 'Fibrofácil blanco 3 mm', color: '#fafaf9', price: 9000, thickness: 0.003 },
];

const EDGE_BANDINGS = [
  {
    code: 'pvc-white-04',
    name: 'PVC 0,4 mm blanco',
    color: '#f5f5f0',
    thickness: 0.0004,
    discount: false,
    pricePerMeter: 450,
  },
  {
    code: 'pvc-white-2',
    name: 'PVC 2 mm blanco',
    color: '#f5f5f0',
    thickness: 0.002,
    discount: true,
    pricePerMeter: 1200,
  },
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
  for (const edgeBanding of EDGE_BANDINGS) {
    const { code, ...data } = edgeBanding;
    await prisma.edgeBanding.upsert({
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
