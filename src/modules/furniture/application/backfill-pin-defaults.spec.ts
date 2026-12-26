import { Prisma, PrismaClient } from '@prisma/client';
import type { Furniture, Hardware, Material } from '@prisma/client';
import { backfillPinDefaults } from './backfill-pin-defaults';

const material = (id: string, name: string, thickness: number): Material => ({
  id,
  code: null,
  name,
  price: new Prisma.Decimal(1000),
  color: '#ffffff',
  thickness,
  boardWidth: 1.83,
  boardHeight: 2.75,
  hasGrain: false,
  supplierId: null,
  supplierCode: null,
  stockSheets: 0,
});

const hinge: Hardware = {
  id: 'hinge-1',
  code: null,
  name: 'Bisagra',
  kind: 'hinge',
  price: new Prisma.Decimal(900),
  unit: 'unit',
  lengthM: null,
  family: null,
  sideClearanceM: null,
  drilling: null,
  supplierId: null,
  supplierCode: null,
  packQty: null,
  stockQty: 0,
};

const furniture = (id: string): Furniture => ({
  id,
  projectId: 'p1',
  type: 'base_cabinet',
  name: null,
  width: 0.8,
  height: 0.72,
  depth: 0.55,
  thickness: 0.018,
  hasBackPanel: true,
  posX: 0,
  posZ: 0,
  frameColor: '#ffffff',
  compartments: [{ id: 'c1', width: 0.764, sections: [{ id: 's1', height: 0.684 }] }],
  materialConfig: {
    defaultMaterialId: 'mel-18',
    overrides: { panels: {}, shelves: {}, compartments: {} },
  },
  construction: {
    back: { type: 'nailed', thickness: 0.003, grooveDepth: 0.008, grooveOffset: 0.015 },
    shelves: { frontSetback: 0.02, widthClearance: 0.001 },
  },
  edgeConfig: { defaultEdgeBandingId: null, overrides: {} },
  fronts: {},
  hardwareConfig: {},
  schemaVersion: 4,
  laborMinutesOverride: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
});

type UpdateArgs = { where: { id: string; updatedAt: Date }; data: Partial<Furniture> };

/** Prisma en memoria: `updateMany` solo pisa la fila si coinciden id y updatedAt. */
function fakePrisma(rows: Furniture[], materials: Material[], hardware: Hardware[]) {
  const updateMany = jest.fn(async ({ where, data }: UpdateArgs) => {
    const index = rows.findIndex(
      (r) => r.id === where.id && r.updatedAt.getTime() === where.updatedAt.getTime(),
    );
    if (index < 0) return { count: 0 };
    rows[index] = { ...rows[index], ...data, updatedAt: new Date() };
    return { count: 1 };
  });
  const client = {
    material: { findMany: async () => materials },
    edgeBanding: { findMany: async () => [] },
    hardware: { findMany: async () => hardware },
    furniture: { findMany: async () => rows.map((r) => ({ ...r })), updateMany },
  } as unknown as PrismaClient;
  return { client, updateMany };
}

const materials = [material('mdf-3', 'Fibrofácil 3 mm', 0.003), material('mel-18', 'Melamina', 0.018)];

describe('backfillPinDefaults', () => {
  it('es idempotente: la segunda pasada no toca ningún mueble', async () => {
    const rows = [furniture('f1'), furniture('f2')];
    const { client, updateMany } = fakePrisma(rows, materials, [hinge]);

    expect(await backfillPinDefaults(client)).toEqual({ total: 2, updated: 2, skipped: 0 });
    expect(rows[0].construction).toMatchObject({ back: { materialId: 'mdf-3' } });
    expect(rows[0].hardwareConfig).toMatchObject({ hingeId: 'hinge-1' });
    const afterFirst = structuredClone(rows);
    updateMany.mockClear();

    expect(await backfillPinDefaults(client)).toEqual({ total: 2, updated: 0, skipped: 0 });
    expect(updateMany).not.toHaveBeenCalled();
    expect(rows).toEqual(afterFirst);
  });

  it('escribe solo la trasera y los herrajes', async () => {
    const { client, updateMany } = fakePrisma([furniture('f1')], materials, [hinge]);

    await backfillPinDefaults(client);

    expect(Object.keys(updateMany.mock.calls[0][0].data).sort()).toEqual([
      'construction',
      'hardwareConfig',
      'hasBackPanel',
    ]);
  });

  it('cuenta como omitido un mueble que cambió mientras corría', async () => {
    const { client, updateMany } = fakePrisma([furniture('f1')], materials, [hinge]);
    updateMany.mockResolvedValueOnce({ count: 0 });

    expect(await backfillPinDefaults(client)).toEqual({ total: 1, updated: 0, skipped: 1 });
  });

  it('no corre sin tableros o sin herrajes en el catálogo', async () => {
    for (const [boards, hardware] of [
      [[], [hinge]],
      [materials, []],
    ] as [Material[], Hardware[]][]) {
      const { client, updateMany } = fakePrisma([furniture('f1')], boards, hardware);

      await expect(backfillPinDefaults(client)).rejects.toThrow('catalog');
      expect(updateMany).not.toHaveBeenCalled();
    }
  });
});
