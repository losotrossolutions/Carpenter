import { buildCutList, type CutPiece } from './cutList';
import { cutListSummary, groupCutList } from './cutListGroup';
import { DEFAULT_CONSTRUCTION } from './types';
import type { BoardMaterialRef, FurnitureCatalog, FurnitureModule } from './types';

const BOARDS: BoardMaterialRef[] = [
  { id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 24_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
  { id: 'mat-b', name: 'Roble', thickness: 0.018, pricePerM2: 40_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
];
const PVC2 = 'pvc-2';
const PVC04 = 'pvc-04';
const CATALOG: FurnitureCatalog = {
  boards: BOARDS,
  hardware: [],
  edges: [
    { id: PVC2, name: 'PVC 2 mm', thickness: 0.002, discount: true, pricePerMeter: 1_000 },
    { id: PVC04, name: 'PVC 0,4 mm', thickness: 0.0004, discount: false, pricePerMeter: 400 },
  ],
};

/** Mueble de referencia: bajo 0,60 × 0,80 × 0,50, 18 mm, 2 vanos, con fondo y PVC 2 mm. */
function referencia(id = 'm1', over: Partial<FurnitureModule> = {}): FurnitureModule {
  return {
    id,
    type: 'base_cabinet',
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    compartments: [
      { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.8 }] },
      { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.8 }] },
    ],
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    materialConfig: {
      defaultMaterialId: 'mat-a',
      overrides: { panels: {}, shelves: {}, compartments: {} },
    },
    edgeConfig: { defaultEdgeBandingId: PVC2, overrides: {} },
    ...over,
  };
}

function pieza(over: Partial<CutPiece> = {}): CutPiece {
  return {
    moduleId: 'm1',
    panelId: 'panel-left',
    role: 'sideLeft',
    label: 'Lateral I',
    lengthM: 0.8,
    widthM: 0.495,
    finishedLengthM: 0.8,
    finishedWidthM: 0.497,
    edges: { L1: PVC2, L2: null, A1: null, A2: null },
    thicknessM: 0.018,
    materialId: 'mat-a',
    areaM2: 0.396,
    grain: null,
    ...over,
  };
}

describe('groupCutList', () => {
  it('dos muebles iguales dan qty 2 en todas las filas y listan ambos muebles', () => {
    const piezas = [...buildCutList(referencia('m1'), CATALOG), ...buildCutList(referencia('m2'), CATALOG)];
    const filas = groupCutList(piezas, CATALOG);
    for (const f of filas) {
      expect(f.moduleIds).toEqual(['m1', 'm2']);
      expect(f.qty % 2).toBe(0);
    }
    expect(filas.reduce((s, f) => s + f.qty, 0)).toBe(piezas.length);
    const lateral = filas.find((f) => f.labels.includes('Lateral I'));
    expect(lateral?.qty).toBe(4);
    expect(lateral?.labels).toEqual(['Lateral I', 'Lateral D']);
  });

  it('un lateral y un tabique con los mismos datos se agrupan sin importar el rol', () => {
    const filas = groupCutList(
      [pieza(), pieza({ panelId: 'separator-1', role: 'divider', label: 'Tabique 1' })],
      CATALOG,
    );
    expect(filas).toHaveLength(1);
    expect(filas[0].qty).toBe(2);
    expect(filas[0].labels).toEqual(['Lateral I', 'Tabique 1']);
  });

  it('cantos distintos no se agrupan', () => {
    const filas = groupCutList(
      [pieza(), pieza({ edges: { L1: PVC04, L2: null, A1: null, A2: null } })],
      CATALOG,
    );
    expect(filas).toHaveLength(2);
    expect(filas.every((f) => f.qty === 1)).toBe(true);
  });

  it('el mismo canto en otro lado no se agrupa', () => {
    const filas = groupCutList(
      [pieza(), pieza({ edges: { L1: null, L2: PVC2, A1: null, A2: null } })],
      CATALOG,
    );
    expect(filas).toHaveLength(2);
  });

  it('las mismas medidas con distintas observaciones no se agrupan', () => {
    const filas = groupCutList([pieza(), pieza({ notes: ['Ranura trasera 8 mm a 15 mm del canto'] })], CATALOG);
    expect(filas).toHaveLength(2);
    expect(filas.map((f) => f.notes)).toEqual(expect.arrayContaining([[], ['Ranura trasera 8 mm a 15 mm del canto']]));
  });

  it('con trasera en ranura separa los laterales ranurados de los tabiques', () => {
    const mod = referencia('m1', {
      construction: { ...DEFAULT_CONSTRUCTION, back: { ...DEFAULT_CONSTRUCTION.back, type: 'grooved' } },
    });
    const filas = groupCutList(buildCutList(mod, CATALOG), CATALOG);
    const conNota = filas.filter((f) => f.notes.length > 0);
    expect(conNota.length).toBeGreaterThan(0);
    expect(filas.some((f) => f.labels.includes('Tabique 1') && f.notes.length === 0)).toBe(true);
  });

  it('ordena por material, largo, ancho y espesor descendentes', () => {
    const filas = groupCutList(
      [
        pieza({ materialId: 'mat-b', lengthM: 0.9 }),
        pieza({ lengthM: 0.5, finishedLengthM: 0.5 }),
        pieza({ lengthM: 0.8, widthM: 0.3, finishedWidthM: 0.3 }),
        pieza({ lengthM: 0.8 }),
        pieza({ materialId: 'desconocido', lengthM: 1 }),
      ],
      CATALOG,
    );
    expect(filas.map((f) => [f.materialId, f.lengthM, f.widthM])).toEqual([
      ['mat-a', 0.8, 0.495],
      ['mat-a', 0.8, 0.3],
      ['mat-a', 0.5, 0.495],
      ['mat-b', 0.9, 0.495],
      ['desconocido', 1, 0.495],
    ]);
  });

  it('el resultado es estable ante cualquier orden de entrada', () => {
    const piezas = [
      ...buildCutList(referencia('m1'), CATALOG),
      ...buildCutList(referencia('m2', { width: 0.8 }), CATALOG),
      ...buildCutList(
        referencia('m3', { edgeConfig: { defaultEdgeBandingId: PVC04, overrides: {} } }),
        CATALOG,
      ),
    ];
    const base = groupCutList(piezas, CATALOG).map((f) => ({ ...f, labels: [...f.labels].sort(), moduleIds: [] }));
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    for (let i = 0; i < 8; i++) {
      const mezcladas = [...piezas].sort(() => rand() - 0.5);
      const filas = groupCutList(mezcladas, CATALOG).map((f) => ({
        ...f,
        labels: [...f.labels].sort(),
        moduleIds: [],
      }));
      expect(filas).toEqual(base);
    }
  });

  it('sin piezas devuelve una lista vacía', () => {
    expect(groupCutList([], CATALOG)).toEqual([]);
  });
});

describe('cutListSummary', () => {
  it('suma m² de corte y metros de canto con merma para el lateral de referencia', () => {
    const filas = groupCutList([pieza(), pieza({ panelId: 'panel-right', label: 'Lateral D' })], CATALOG);
    const r = cutListSummary(filas, CATALOG);
    // 2 × 0,8 × 0,495 = 0,792 m²; canto L1 = 0,8 + 0,03 = 0,83 m por pieza.
    expect(r.materials).toEqual([
      { materialId: 'mat-a', materialName: 'Melamina blanca', areaM2: 0.792, pieces: 2 },
    ]);
    expect(r.edges).toEqual([{ edgeBandingId: PVC2, edgeBandingName: 'PVC 2 mm', meters: 1.66 }]);
    expect(r.totalAreaM2).toBe(0.792);
    expect(r.totalEdgeMeters).toBe(1.66);
  });

  it('ordena por nombre y totaliza varios materiales y tapacantos', () => {
    const filas = groupCutList(
      [
        pieza({ materialId: 'mat-b' }),
        pieza(),
        pieza({ edges: { L1: PVC04, L2: PVC04, A1: null, A2: null } }),
      ],
      CATALOG,
    );
    const r = cutListSummary(filas, CATALOG);
    expect(r.materials.map((m) => m.materialName)).toEqual(['Melamina blanca', 'Roble']);
    expect(r.edges.map((e) => e.edgeBandingName)).toEqual(['PVC 0,4 mm', 'PVC 2 mm']);
    expect(r.edges.map((e) => e.meters)).toEqual([1.66, 1.66]);
    expect(r.totalAreaM2).toBeCloseTo(3 * 0.396, 4);
    expect(r.totalEdgeMeters).toBe(3.32);
  });

  it('separa en filas dos piezas iguales con distinta veta', () => {
    const filas = groupCutList(
      [pieza({ grain: 'length' }), pieza({ panelId: 'panel-right', grain: 'width' })],
      CATALOG,
    );
    expect(filas).toHaveLength(2);
    expect(filas.map((f) => f.qty)).toEqual([1, 1]);
  });

  it('sin filas devuelve todo en cero', () => {
    expect(cutListSummary([], CATALOG)).toEqual({
      materials: [],
      edges: [],
      totalAreaM2: 0,
      totalEdgeMeters: 0,
    });
  });
});
