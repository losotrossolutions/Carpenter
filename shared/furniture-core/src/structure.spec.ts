import { calculateFurnitureCost } from './cost';
import { normalizeFurnitureModule, sectionsTotalM } from './structure';
import { DEFAULT_CONSTRUCTION } from './types';
import type { BoardMaterialRef, FurnitureCatalog, FurnitureModule } from './types';

const BOARDS: BoardMaterialRef[] = [
  { id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 10_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
  { id: 'mat-b', name: 'Roble', thickness: 0.018, pricePerM2: 20_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
];
const CATALOG: FurnitureCatalog = { boards: BOARDS, edges: [], hardware: [] };
const CATALOG_HW: FurnitureCatalog = {
  ...CATALOG,
  hardware: [
    { id: 'h-hinge', name: 'Bisagra', kind: 'hinge', price: 500, unit: 'unit', lengthM: null, family: null, sideClearanceM: null },
    { id: 'h-slide', name: 'Corredera', kind: 'slide', price: 3_000, unit: 'pair', lengthM: 0.4, family: 'fam-a', sideClearanceM: 0.0125 },
    { id: 'h-handle', name: 'Manija', kind: 'handle', price: 800, unit: 'unit', lengthM: null, family: null, sideClearanceM: null },
  ],
};

const sum = (xs: number[]): number => xs.reduce((a, x) => a + x, 0);

function baseModule(over: Partial<FurnitureModule> = {}): FurnitureModule {
  return {
    id: 'm1',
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
    ...over,
  };
}

/** Generador pseudoaleatorio con semilla fija (mulberry32). */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('normalizeFurnitureModule', () => {
  it('ajusta los vanos para que sumen el ancho del mueble', () => {
    const mod = baseModule({
      compartments: [
        { id: 'c1', width: 0.5, sections: [{ id: 's1', height: 0.8 }] },
        { id: 'c2', width: 0.5, sections: [{ id: 's2', height: 0.8 }] },
      ],
    });
    const out = normalizeFurnitureModule(mod, CATALOG);
    expect(sum(out.compartments.map((c) => c.width))).toBeCloseTo(0.6, 6);
  });

  it('ajusta las secciones de cada vano para que sumen el alto', () => {
    const mod = baseModule({
      compartments: [
        {
          id: 'c1',
          width: 0.3,
          sections: [
            { id: 'a', height: 0.2 },
            { id: 'b', height: 0.2 },
          ],
        },
        { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.1 }] },
      ],
    });
    const out = normalizeFurnitureModule(mod, CATALOG);
    for (const c of out.compartments) {
      expect(sectionsTotalM(c.sections)).toBeCloseTo(0.8, 6);
    }
  });

  it('reemplaza materiales inexistentes por el primero del catálogo', () => {
    const mod = baseModule({
      materialConfig: {
        defaultMaterialId: 'no-existe',
        overrides: {
          panels: { 'panel-left': 'no-existe', 'panel-top': 'mat-b' },
          shelves: {},
          compartments: {},
        },
      },
    });
    const out = normalizeFurnitureModule(mod, CATALOG);
    expect(out.materialConfig?.defaultMaterialId).toBe('mat-a');
    expect(out.materialConfig?.overrides.panels).toEqual({ 'panel-top': 'mat-b' });
  });

  it('con catálogo vacío conserva la configuración de materiales', () => {
    const mod = baseModule({
      materialConfig: {
        defaultMaterialId: 'x',
        overrides: { panels: { 'panel-left': 'y' }, shelves: {}, compartments: {} },
      },
    });
    const out = normalizeFurnitureModule(mod, { boards: [], edges: [], hardware: [] });
    expect(out.materialConfig?.defaultMaterialId).toBe('x');
    expect(out.materialConfig?.overrides.panels).toEqual({ 'panel-left': 'y' });
  });

  it('las secciones suman el alto y es idempotente aunque alguna quede al mínimo de 24 mm', () => {
    const mod = baseModule({
      height: 0.444,
      compartments: [
        {
          id: 'c1',
          width: 0.3,
          sections: [
            { id: 'a', height: 0.736 },
            { id: 'b', height: 0.886 },
            { id: 'c', height: 0.081 },
          ],
        },
        { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.1 }] },
      ],
    });
    const once = normalizeFurnitureModule(mod, CATALOG);
    expect(sum(once.compartments[0].sections.map((s) => s.height))).toBeCloseTo(0.444, 9);
    expect(once.compartments[0].sections.every((s) => s.height >= 0.024 - 1e-9)).toBe(true);
    expect(normalizeFurnitureModule(once, CATALOG)).toEqual(once);
  });

  it('los vanos suman el ancho y es idempotente aunque alguno quede en el mínimo de 50 mm', () => {
    const mod = baseModule({
      width: 0.9,
      compartments: [
        { id: 'c1', width: 2, sections: [] },
        { id: 'c2', width: 0.01, sections: [] },
        { id: 'c3', width: 0.5, sections: [] },
      ],
    });
    const once = normalizeFurnitureModule(mod, CATALOG);
    const widths = once.compartments.map((c) => c.width);
    expect(sum(widths)).toBeCloseTo(0.9, 9);
    expect(widths.every((w) => w >= 0.05 - 1e-9)).toBe(true);
    expect(widths[1]).toBeCloseTo(0.05, 9);
    expect(normalizeFurnitureModule(once, CATALOG)).toEqual(once);
  });

  it('con un ancho que no es múltiplo de 1 mm los vanos difieren del ancho en menos de 1 mm', () => {
    const mod = baseModule({
      width: 0.6004,
      compartments: [
        { id: 'c1', width: 0.2, sections: [] },
        { id: 'c2', width: 0.45, sections: [] },
      ],
    });
    const once = normalizeFurnitureModule(mod, CATALOG);
    expect(Math.abs(sum(once.compartments.map((c) => c.width)) - 0.6004)).toBeLessThan(0.001);
    expect(normalizeFurnitureModule(once, CATALOG)).toEqual(once);
  });

  it('no reescala medidas que ya están en mm, respetan mínimos y suman el total', () => {
    const mod = baseModule({
      compartments: [
        { id: 'c1', width: 0.35, sections: [{ id: 'a', height: 0.3 }, { id: 'b', height: 0.5 }] },
        { id: 'c2', width: 0.25, sections: [{ id: 'c', height: 0.8 }] },
      ],
    });
    const out = normalizeFurnitureModule(mod, CATALOG);
    expect(out.compartments).toEqual(mod.compartments);
  });

  it('limpia el ruido de coma flotante de medidas que ya encajan', () => {
    const mod = baseModule({
      compartments: [
        { id: 'c1', width: 0.19999999999999998, sections: [{ id: 'a', height: 0.39999999999999997 }, { id: 'a2', height: 0.4 }] },
        { id: 'c2', width: 0.4, sections: [{ id: 'b', height: 0.8 }] },
      ],
    });
    const out = normalizeFurnitureModule(mod, CATALOG);
    expect(out.compartments[0].width).toBe(0.2);
    expect(out.compartments[0].sections[0].height).toBe(0.4);
  });

  it('con proporciones extremas deja sumas exactas e idempotencia (1000 entradas)', () => {
    const rand = rng(777);
    const between = (lo: number, hi: number): number => lo + rand() * (hi - lo);
    const extreme = (): number => (rand() < 0.4 ? between(0.001, 0.03) : between(0.05, 3));

    for (let i = 0; i < 1000; i++) {
      const height = between(0.2, 2.4);
      const width = between(0.3, 2.4);
      // Dentro de lo factible: n × mínimo <= total.
      const nComp = 1 + Math.floor(rand() * Math.min(8, Math.floor(width / 0.05)));
      const maxSec = Math.max(1, Math.floor(height / 0.024));
      const compartments = Array.from({ length: nComp }, (_, k) => {
        const nSec = 1 + Math.floor(rand() * Math.min(6, maxSec));
        return {
          id: `c${k}`,
          width: extreme(),
          sections: Array.from({ length: nSec }, (_, j) => ({ id: `c${k}s${j}`, height: extreme() })),
        };
      });
      const mod = baseModule({ width, height, compartments });
      const once = normalizeFurnitureModule(mod, CATALOG);
      expect(Math.abs(sum(once.compartments.map((c) => c.width)) - once.width)).toBeLessThan(0.001);
      for (const c of once.compartments) {
        expect(c.width).toBeGreaterThanOrEqual(0.05 - 1e-9);
        if (c.sections.length > 1) {
          expect(Math.abs(sectionsTotalM(c.sections) - once.height)).toBeLessThan(0.0005 + 1e-9);
          expect(c.sections.every((s) => s.height >= 0.024 - 1e-9)).toBe(true);
        }
      }
      expect({ i, twice: normalizeFurnitureModule(once, CATALOG) }).toEqual({ i, twice: once });
    }
  });

  it('es idempotente con entradas pseudoaleatorias (medidas no múltiplos de 1 mm)', () => {
    const rand = rng(20_240_601);
    const between = (lo: number, hi: number): number => lo + rand() * (hi - lo);
    const ids = ['mat-a', 'mat-b', 'fantasma'];
    // Ids de herrajes buenos, de otro tipo, inexistentes y null.
    const hwIds = ['h-hinge', 'h-slide', 'h-handle', 'fantasma', null];
    const families = ['fam-a', 'fantasma', null];

    for (let i = 0; i < 300; i++) {
      const height = between(0.4, 2.4);
      const nComp = 1 + Math.floor(rand() * 4);
      const compartments = Array.from({ length: nComp }, (_, k) => {
        // Secciones de tamaño parecido para que ninguna llegue al mínimo al reescalar.
        const nSec = Math.floor(rand() * 4);
        return {
          id: `c${k}`,
          width: between(0.1, 0.7),
          sections: Array.from({ length: nSec }, (_, j) => ({
            id: `c${k}s${j}`,
            height: (height / nSec) * between(0.5, 1.5),
          })),
        };
      });
      const mod = baseModule({
        width: between(0.4, 2.4),
        height,
        depth: between(0.2, 0.9),
        thickness: between(0.006, 0.04),
        compartments,
        construction: {
          back: {
            type: (['none', 'nailed', 'grooved'] as const)[Math.floor(rand() * 3)],
            thickness: between(0, 0.03),
            materialId: ids[Math.floor(rand() * ids.length)],
            grooveDepth: between(0, 0.03),
            grooveOffset: between(-0.01, 0.08),
          },
          shelves: { frontSetback: between(-0.01, 0.2), widthClearance: between(-0.001, 0.01) },
          fronts: { gap: between(0, 0.01) },
          drawers: {
            heightReduction: between(0, 0.2),
            boxMaterialId: ids[Math.floor(rand() * ids.length)],
          },
        },
        hardwareConfig: {
          hingeId: hwIds[Math.floor(rand() * hwIds.length)],
          slideFamily: families[Math.floor(rand() * families.length)],
          handleId: hwIds[Math.floor(rand() * hwIds.length)],
        },
        materialConfig: {
          defaultMaterialId: ids[Math.floor(rand() * ids.length)],
          overrides: {
            panels: { 'panel-left': ids[Math.floor(rand() * ids.length)] },
            shelves: {},
            compartments: {},
          },
        },
      });
      const once = normalizeFurnitureModule(mod, CATALOG_HW);
      const twice = normalizeFurnitureModule(once, CATALOG_HW);
      expect({ i, twice }).toEqual({ i, twice: once });
    }
  });

  it('rellena construction en datos viejos y respeta que no tengan trasera', () => {
    const conFondo = normalizeFurnitureModule(baseModule(), CATALOG);
    expect(conFondo.construction).toEqual({
      ...DEFAULT_CONSTRUCTION,
      back: { ...DEFAULT_CONSTRUCTION.back, materialId: 'mat-a' },
    });
    expect(conFondo.hasBackPanel).toBe(true);
    const sinFondo = normalizeFurnitureModule(baseModule({ hasBackPanel: false }), CATALOG);
    expect(sinFondo.construction?.back.type).toBe('none');
    expect(sinFondo.hasBackPanel).toBe(false);
  });

  it('deriva hasBackPanel de construction aunque se contradigan', () => {
    const base = baseModule();
    const a = normalizeFurnitureModule(
      baseModule({
        hasBackPanel: true,
        construction: { ...DEFAULT_CONSTRUCTION, back: { ...DEFAULT_CONSTRUCTION.back, type: 'none' } },
      }),
      CATALOG,
    );
    expect(a.hasBackPanel).toBe(false);
    const b = normalizeFurnitureModule(
      {
        ...base,
        hasBackPanel: false,
        construction: {
          ...DEFAULT_CONSTRUCTION,
          back: { ...DEFAULT_CONSTRUCTION.back, type: 'grooved' },
        },
      },
      CATALOG,
    );
    expect(b.hasBackPanel).toBe(true);
  });

  it('reemplaza el back.materialId que no está en el catálogo y conserva el válido', () => {
    const conId = (materialId: string): FurnitureModule =>
      baseModule({
        construction: {
          ...DEFAULT_CONSTRUCTION,
          back: { ...DEFAULT_CONSTRUCTION.back, materialId },
        },
      });
    const fuera = normalizeFurnitureModule(conId('fantasma'), CATALOG);
    expect(fuera.construction?.back.materialId).toBe('mat-a');
    expect(normalizeFurnitureModule(conId('mat-b'), CATALOG).construction?.back.materialId).toBe(
      'mat-b',
    );
  });
});

describe('normalizeFurnitureModule fija la trasera', () => {
  const tablero3mm = (id: string, name: string): BoardMaterialRef => ({
    ...BOARDS[0],
    id,
    name,
    thickness: 0.003,
    pricePerM2: 99_000,
  });

  it('fija el tablero de su espesor y es idempotente, también con trasera none', () => {
    const catalog = { ...CATALOG, boards: [...BOARDS, tablero3mm('mat-3', 'Zócalo 3 mm')] };
    for (const hasBackPanel of [true, false]) {
      const once = normalizeFurnitureModule(baseModule({ hasBackPanel }), catalog);
      expect(once.construction?.back.materialId).toBe('mat-3');
      expect(normalizeFurnitureModule(once, catalog)).toEqual(once);
    }
  });

  it('con catálogo de tableros vacío no fija nada', () => {
    const out = normalizeFurnitureModule(baseModule(), { boards: [], edges: [], hardware: [] });
    expect(out.construction?.back.materialId).toBeUndefined();
  });

  it('un tablero de 3 mm nuevo y primero por nombre no cambia la trasera ni el costo', () => {
    const saved = normalizeFurnitureModule(baseModule(), CATALOG);
    const before = calculateFurnitureCost(saved, CATALOG).total;
    const catalog = { ...CATALOG, boards: [tablero3mm('mat-3', 'Aglomerado 3 mm'), ...BOARDS] };
    const after = normalizeFurnitureModule(saved, catalog);
    expect(after.construction?.back.materialId).toBe('mat-a');
    expect(calculateFurnitureCost(after, catalog).total).toBe(before);
  });
});
