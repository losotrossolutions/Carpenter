import type { Furniture } from '@prisma/client';
import type { FurnitureCatalog } from '@core/types';
import { pinFurnitureDefaults } from './pin-defaults';

const catalog: FurnitureCatalog = {
  boards: [
    {
      id: 'mdf-3',
      name: 'Fibrofácil 3 mm',
      thickness: 0.003,
      pricePerM2: 4000,
      boardLengthM: 2.75,
      boardWidthM: 1.83,
      hasGrain: false,
    },
    {
      id: 'mel-18',
      name: 'Melamina 18 mm',
      thickness: 0.018,
      pricePerM2: 12000,
      boardLengthM: 2.75,
      boardWidthM: 1.83,
      hasGrain: false,
    },
  ],
  edges: [],
  hardware: [
    {
      id: 'hinge-1',
      name: 'Bisagra',
      kind: 'hinge',
      price: 900,
      unit: 'unit',
      lengthM: null,
      family: null,
      sideClearanceM: null,
    },
  ],
};

const row: Furniture = {
  id: 'f1',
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
};

describe('pinFurnitureDefaults', () => {
  it('fija la trasera y los herrajes de una fila que no los tiene', () => {
    const pinned = pinFurnitureDefaults(row, catalog);

    expect(pinned?.construction).toMatchObject({ back: { materialId: 'mdf-3' } });
    expect(pinned?.hardwareConfig).toMatchObject({ hingeId: 'hinge-1' });
    expect(pinned?.hasBackPanel).toBe(true);
  });

  it('devuelve null en una fila ya fijada', () => {
    const pinned = pinFurnitureDefaults(row, catalog);

    expect(pinFurnitureDefaults({ ...row, ...pinned } as Furniture, catalog)).toBeNull();
  });
});
