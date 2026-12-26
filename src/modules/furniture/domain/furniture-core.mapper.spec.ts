import type { EdgeBanding, Furniture, Hardware, Material } from '@prisma/client';
import { DEFAULT_CONSTRUCTION } from '@core/types';
import {
  edgeBandingsToCatalog,
  furnitureToCoreModule,
  hardwareToCatalog,
  materialsToCatalog,
  toFurnitureCatalog,
} from './furniture-core.mapper';

const MAT_A = '33333333-3333-4333-8333-333333333333';

function row(): Furniture {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    projectId: '11111111-1111-4111-8111-111111111111',
    type: 'base_cabinet',
    name: 'Bajo',
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    hasBackPanel: true,
    posX: 1,
    posZ: 2,
    frameColor: '#8b7355',
    compartments: [
      { id: 'c1', width: 0.1, sections: [{ id: 's1', height: 0.5 }] },
      { id: 'c2', width: 0.1, sections: [{ id: 's2', height: 0.5 }] },
    ],
    materialConfig: {
      defaultMaterialId: MAT_A,
      overrides: { panels: {}, shelves: {}, compartments: {} },
    },
    schemaVersion: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as Furniture;
}

describe('furniture-core.mapper', () => {
  it('convierte materiales a catálogo con precio numérico', () => {
    const catalog = materialsToCatalog([
      {
        id: MAT_A,
        name: 'Melamina',
        thickness: 0.018,
        price: '24000.50',
        boardWidth: 1.83,
        boardHeight: 2.75,
        hasGrain: true,
      } as unknown as Material,
    ]);
    // Las medidas de placa se ordenan: largo ≥ ancho, aunque vengan invertidas.
    expect(catalog).toEqual([
      {
        id: MAT_A,
        name: 'Melamina',
        thickness: 0.018,
        pricePerM2: 24000.5,
        boardLengthM: 2.75,
        boardWidthM: 1.83,
        hasGrain: true,
      },
    ]);
  });

  it('toFurnitureCatalog pasa el color del material al tablero', () => {
    const material = {
      id: MAT_A,
      name: 'Melamina',
      thickness: 0.018,
      price: '1',
      boardWidth: 1.83,
      boardHeight: 2.75,
      hasGrain: false,
      color: '#d9c7a3',
    } as unknown as Material;
    expect(toFurnitureCatalog([material], []).boards[0].color).toBe('#d9c7a3');
  });

  it('una fila vieja sin construction recibe la de por defecto', () => {
    const catalog = {
      boards: [{ id: MAT_A, name: 'Melamina', thickness: 0.018, pricePerM2: 1, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false }],
      edges: [],

      hardware: [],
    };
    const mod = furnitureToCoreModule(row(), catalog);
    expect(mod.construction).toEqual({
      ...DEFAULT_CONSTRUCTION,
      back: { ...DEFAULT_CONSTRUCTION.back, materialId: MAT_A },
    });
    expect(mod.hasBackPanel).toBe(true);
  });

  it('una fila con trasera en ranura conserva su construction', () => {
    const catalog = {
      boards: [{ id: MAT_A, name: 'Melamina', thickness: 0.018, pricePerM2: 1, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false }],
      edges: [],

      hardware: [],
    };
    const construction = {
      back: { type: 'grooved', thickness: 0.006, grooveDepth: 0.01, grooveOffset: 0.02 },
      shelves: { frontSetback: 0.03, widthClearance: 0.002 },
      fronts: { gap: 0.004 },
      drawers: { heightReduction: 0.06 },
    };
    const mod = furnitureToCoreModule({ ...row(), construction } as unknown as Furniture, catalog);
    expect(mod.construction).toEqual({
      ...construction,
      back: { ...construction.back, materialId: MAT_A },
    });
  });

  it('una fila con edgeConfig la conserva y descarta lo que ya no existe', () => {
    const EDGE = '55555555-5555-4555-8555-555555555555';
    const catalog = {
      boards: [{ id: MAT_A, name: 'Melamina', thickness: 0.018, pricePerM2: 1, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false }],
      edges: [{ id: EDGE, name: 'PVC', thickness: 0.001, discount: true, pricePerMeter: 1 }],

      hardware: [],
    };
    const edgeConfig = {
      defaultEdgeBandingId: EDGE,
      overrides: { 'panel-left': { L2: EDGE, A1: null }, 'panel-fantasma': { L1: EDGE } },
    };
    const mod = furnitureToCoreModule({ ...row(), edgeConfig } as unknown as Furniture, catalog);
    expect(mod.edgeConfig).toEqual({
      defaultEdgeBandingId: EDGE,
      overrides: { 'panel-left': { L2: EDGE, A1: null } },
    });
  });

  it('una fila vieja sin fronts queda sin frentes', () => {
    const catalog = {
      boards: [{ id: MAT_A, name: 'Melamina', thickness: 0.018, pricePerM2: 1, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false }],
      edges: [],

      hardware: [],
    };
    expect(furnitureToCoreModule(row(), catalog).fronts).toEqual({});
  });

  it('una fila con fronts los conserva, reescala al alto y descarta vanos inexistentes', () => {
    const catalog = {
      boards: [{ id: MAT_A, name: 'Melamina', thickness: 0.018, pricePerM2: 1, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false }],
      edges: [],

      hardware: [],
    };
    const fronts = {
      c1: [
        { id: 'z1', height: 0.4, kind: 'drawer' },
        { id: 'z2', height: 0.2, kind: 'door', hinge: 'right' },
      ],
      fantasma: [{ id: 'z3', height: 0.6, kind: 'door', hinge: 'left' }],
    };
    const mod = furnitureToCoreModule({ ...row(), fronts } as unknown as Furniture, catalog);
    expect(Object.keys(mod.fronts ?? {})).toEqual(['c1']);
    const heights = mod.fronts?.c1.map((z) => z.height) ?? [];
    expect(heights[0]).toBeCloseTo(0.5333, 4);
    expect(heights[0] + heights[1]).toBeCloseTo(0.8, 9);
    expect(mod.fronts?.c1[1].hinge).toBe('right');
  });

  it('lee una fila sin normalizar como módulo coherente', () => {
    const catalog = {
      boards: [{ id: MAT_A, name: 'Melamina', thickness: 0.018, pricePerM2: 1, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false }],
      edges: [],

      hardware: [],
    };
    const mod = furnitureToCoreModule(row(), catalog);
    const sum = mod.compartments.reduce((s, c) => s + c.width, 0);
    expect(sum).toBeCloseTo(0.6, 6);
    expect(mod.id).toBe('22222222-2222-4222-8222-222222222222');
    expect(mod.materialConfig?.defaultMaterialId).toBe(MAT_A);
  });
});

describe('proveedor y unidades de compra', () => {
  const withSupplier = { supplierId: 'sup-1', supplierCode: 'ART-9' };
  const without = { supplierId: null, supplierCode: null };

  it('los tableros pasan el proveedor y su código, o null', () => {
    const rows = [withSupplier, without].map(
      (extra) =>
        ({ id: MAT_A, price: '1', boardWidth: 1.83, boardHeight: 2.75, ...extra }) as unknown as Material,
    );
    const boards = materialsToCatalog(rows);
    expect(boards.map((b) => [b.supplierId, b.supplierCode])).toEqual([
      ['sup-1', 'ART-9'],
      [null, null],
    ]);
  });

  it('los tapacantos pasan además los metros por rollo', () => {
    const rows = [
      { ...withSupplier, rollLengthM: 50 },
      { ...without, rollLengthM: null },
    ].map((extra) => ({ id: 'e1', pricePerMeter: '1', ...extra }) as unknown as EdgeBanding);
    const edges = edgeBandingsToCatalog(rows);
    expect(edges.map((e) => [e.supplierId, e.supplierCode, e.rollLengthM])).toEqual([
      ['sup-1', 'ART-9', 50],
      [null, null, null],
    ]);
  });

  it('los herrajes pasan además las unidades por caja', () => {
    const rows = [
      { ...withSupplier, packQty: 10 },
      { ...without, packQty: null },
    ].map((extra) => ({ id: 'h1', kind: 'hinge', price: 1, ...extra }) as unknown as Hardware);
    const hardware = hardwareToCatalog(rows);
    expect(hardware.map((h) => [h.supplierId, h.supplierCode, h.packQty])).toEqual([
      ['sup-1', 'ART-9', 10],
      [null, null, null],
    ]);
  });
});

describe('hardwareToCatalog', () => {
  it('pasa las medidas de perforación y null', () => {
    const drilling = { plateSetbackM: 0.045 };
    const rows = [{ drilling }, { drilling: null }].map(
      (extra) => ({ id: 'h1', kind: 'hinge', price: 900, ...extra }) as unknown as Hardware,
    );
    expect(hardwareToCatalog(rows).map((h) => h.drilling)).toEqual([drilling, null]);
  });
});
