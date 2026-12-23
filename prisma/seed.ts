import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/** Placa comercial por defecto (m): largo × ancho. */
const BOARD = { boardWidth: 2.75, boardHeight: 1.83 };

const MATERIALS = [
  {
    code: 'melamine-white',
    name: 'Melamina blanca',
    color: '#f5f5f0',
    price: 24000,
    hasGrain: false,
    ...BOARD,
  },
  {
    code: 'melamine-black',
    name: 'Melamina negra',
    color: '#1c1917',
    price: 27000,
    hasGrain: false,
    ...BOARD,
  },
  { code: 'wood-oak', name: 'Roble', color: '#c4a574', price: 52000, hasGrain: true, ...BOARD },
  { code: 'wood-walnut', name: 'Nogal', color: '#5c4033', price: 64000, hasGrain: true, ...BOARD },
  {
    code: 'hdf-white-3',
    name: 'Fibrofácil blanco 3 mm',
    color: '#fafaf9',
    price: 9000,
    thickness: 0.003,
    hasGrain: false,
    boardWidth: 2.6,
    boardHeight: 1.83,
  },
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

const SLIDE_LENGTHS_M = [0.3, 0.35, 0.4, 0.45, 0.5, 0.55];
const SLIDE_PRICES = [7000, 7600, 8200, 8800, 9400, 10_000];

const HARDWARE = [
  {
    code: 'hinge-cup-35-soft',
    name: 'Bisagra cazoleta 35 mm cierre suave',
    kind: 'hinge',
    unit: 'unit',
    price: 1800,
  },
  ...SLIDE_LENGTHS_M.map((lengthM, i) => ({
    code: `slide-tel45-${Math.round(lengthM * 1000)}`,
    name: `Corredera telescópica 45 · ${Math.round(lengthM * 1000)} mm`,
    kind: 'slide',
    unit: 'pair',
    family: 'telescopica-45',
    lengthM,
    sideClearanceM: 0.0125,
    price: SLIDE_PRICES[i],
  })),
  {
    code: 'handle-bar-128',
    name: 'Manija barral 128 mm',
    kind: 'handle',
    unit: 'unit',
    price: 2600,
  },
];

/**
 * Crea solo lo que falta por `code`: nunca actualiza una fila existente, así que no pisa los
 * precios (ni ningún otro campo) editados.
 */
async function main(): Promise<void> {
  const materials = await prisma.material.createMany({ data: MATERIALS, skipDuplicates: true });
  const edgeBandings = await prisma.edgeBanding.createMany({
    data: EDGE_BANDINGS,
    skipDuplicates: true,
  });
  const hardware = await prisma.hardware.createMany({ data: HARDWARE, skipDuplicates: true });
  console.log(
    `Seed: creados ${materials.count} materiales, ${edgeBandings.count} tapacantos y ${hardware.count} herrajes.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
