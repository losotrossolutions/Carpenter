import { buildCutList } from './cutList';
import {
  buildCutLayout,
  cutLayoutPieces,
  CUT_LAYOUT_LIMITS,
  DEFAULT_CUT_LAYOUT_SETTINGS,
  furnitureDisplayNames,
  guillotineLayout,
  type CutLayoutSettings,
  type CutLayoutStock,
  type LayoutPiece,
  type MaterialStock,
  type SheetSpec,
} from './cutLayout';
import { cutLayoutViolations } from './cutLayout.invariants';
import { groupCutList } from './cutListGroup';
import { ORDER_CATALOG, referenceModules } from './purchaseOrder.fixture';
import { normalizeFurnitureModule } from './structure';
import { defaultFrontsForTemplate } from './templates';
import type {
  BoardMaterialRef,
  FrontZone,
  FurnitureCatalog,
  FurnitureModule,
  HardwareRef,
} from './types';

const SHEET: SheetSpec = { lengthM: 2.75, widthM: 1.83 };
const SETTINGS: CutLayoutSettings = { sawKerfM: 0.004, boardTrimM: 0.01 };

const pieza = (
  ref: string,
  lengthM: number,
  widthM: number,
  grain: LayoutPiece['grain'] = null,
): LayoutPiece => ({ ref, lengthM, widthM, grain });

/** Corre el motor y verifica los invariantes del plan. */
function plan(
  pieces: LayoutPiece[],
  sheet: SheetSpec = SHEET,
  settings: CutLayoutSettings = SETTINGS,
) {
  const result = guillotineLayout(pieces, sheet, settings);
  expect(cutLayoutViolations(pieces, sheet, settings, result)).toEqual([]);
  return result;
}

describe('guillotineLayout: criterios', () => {
  it('dos piezas de 1,363 × 1,81 sin veta entran en 1 placa con 98,04 % de aprovechamiento', () => {
    const r = plan([pieza('a', 1.363, 1.81), pieza('b', 1.363, 1.81)]);
    expect(r.sheets).toHaveLength(1);
    expect(r.unplaced).toEqual([]);
    const usado = r.sheets[0].usedAreaM2;
    expect((usado / (SHEET.lengthM * SHEET.widthM)) * 100).toBeCloseTo(98.04, 2);
  });

  it('con 1,364 hacen falta 2 placas', () => {
    const r = plan([pieza('a', 1.364, 1.81), pieza('b', 1.364, 1.81)]);
    expect(r.sheets).toHaveLength(2);
  });

  it('una pieza de 2,80 × 0,50 no entra: too-large', () => {
    const r = plan([pieza('a', 2.8, 0.5)]);
    expect(r.sheets).toHaveLength(0);
    expect(r.unplaced).toEqual([{ ref: 'a', reason: 'too-large' }]);
  });

  it('0,30 × 1,85 con veta length queda sin colocar por la veta', () => {
    const r = plan([pieza('a', 0.3, 1.85, 'length')]);
    expect(r.unplaced).toEqual([{ ref: 'a', reason: 'grain' }]);
  });

  it('0,30 × 1,85 con veta width se coloca girada a lo largo de la placa', () => {
    const r = plan([pieza('a', 0.3, 1.85, 'width')]);
    expect(r.unplaced).toEqual([]);
    expect(r.sheets[0].placements[0]).toMatchObject({ sizeX: 1.85, sizeY: 0.3, rotated: true });
  });

  it('la misma pieza sin veta se coloca girada', () => {
    const r = plan([pieza('a', 0.3, 1.85)]);
    expect(r.unplaced).toEqual([]);
    expect(r.sheets[0].placements[0]).toMatchObject({ rotated: true, sizeX: 1.85, sizeY: 0.3 });
  });

  it('30 piezas de 0,60 × 0,40 sin veta ocupan 2 placas', () => {
    const piezas = Array.from({ length: 30 }, (_, i) => pieza(`p${String(i).padStart(2, '0')}`, 0.6, 0.4));
    const r = plan(piezas);
    expect(r.unplaced).toEqual([]);
    expect(r.sheets).toHaveLength(2);
  });

  it('dos llamadas con la misma entrada devuelven el mismo plan', () => {
    const piezas = Array.from({ length: 20 }, (_, i) =>
      pieza(`p${i}`, 0.3 + (i % 5) * 0.11, 0.2 + (i % 3) * 0.17, i % 4 === 0 ? 'length' : null),
    );
    const a = guillotineLayout(piezas, SHEET, SETTINGS);
    const b = guillotineLayout([...piezas].reverse(), SHEET, SETTINGS);
    expect(guillotineLayout(piezas, SHEET, SETTINGS)).toEqual(a);
    // El orden de entrada no cambia el plan.
    expect(b).toEqual(a);
  });
});

describe('guillotineLayout: partición', () => {
  const placa: SheetSpec = { lengthM: 1, widthM: 1 };
  const sinRefilado: CutLayoutSettings = { sawKerfM: 0.004, boardTrimM: 0 };

  it('encaje exacto en X: 0,498 + sierra + 0,498 = 1,000 entra en una placa', () => {
    const r = plan([pieza('a', 0.498, 1), pieza('b', 0.498, 1)], placa, sinRefilado);
    expect(r.sheets).toHaveLength(1);
    const xs = r.sheets[0].placements.map((p) => p.x).sort((a, b) => a - b);
    expect(xs[0]).toBe(0);
    expect(xs[1]).toBeCloseTo(0.502, 9);
  });

  it('encaje exacto en Y: dos piezas de 1 × 0,498 entran apiladas', () => {
    const r = plan([pieza('a', 1, 0.498), pieza('b', 1, 0.498)], placa, sinRefilado);
    expect(r.sheets).toHaveLength(1);
    const ys = r.sheets[0].placements.map((p) => p.y).sort((a, b) => a - b);
    expect(ys[1]).toBeCloseTo(0.502, 9);
  });

  it('un sobrante menor que la sierra no deja libre: la placa queda llena', () => {
    // 0,998 deja 0,002 de sobrante en X, menor que la sierra de 0,004.
    const r = plan([pieza('a', 0.998, 1, 'length'), pieza('b', 0.001, 0.5, 'length')], placa, sinRefilado);
    expect(r.sheets).toHaveLength(2);
    expect(r.sheets[0].placements.map((p) => p.ref)).toEqual(['a']);
    expect(r.sheets[0].remnants).toEqual([]);
  });

  it('con sierra 0 las piezas quedan pegadas', () => {
    const r = plan([pieza('a', 0.5, 1), pieza('b', 0.5, 1)], placa, { sawKerfM: 0, boardTrimM: 0 });
    expect(r.sheets).toHaveLength(1);
  });

  it('informa como sobrante el libre con los dos lados de 0,15 m o más', () => {
    const r = plan([pieza('a', 0.5, 0.5, 'length')], placa, sinRefilado);
    expect(r.sheets[0].remnants).toEqual([
      { x: 0.504, y: 0, sizeX: expect.closeTo(0.496, 9), sizeY: 1 },
      { x: 0, y: 0.504, sizeX: 0.5, sizeY: expect.closeTo(0.496, 9) },
    ]);
  });

  it('descarta como sobrante un libre con un lado menor que 0,15 m', () => {
    const r = plan([pieza('a', 0.9, 0.9, 'length')], placa, sinRefilado);
    expect(r.sheets[0].remnants).toEqual([]);
  });
});

/** Generador pseudoaleatorio con semilla (mulberry32). */
function aleatorio(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('guillotineLayout: invariantes con piezas aleatorias', () => {
  it('200 conjuntos con veta mezclada cumplen los invariantes y no pierden piezas', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rand = aleatorio(seed);
      const n = 1 + Math.floor(rand() * 40);
      const piezas: LayoutPiece[] = Array.from({ length: n }, (_, i) => {
        const g = rand();
        return pieza(
          `s${seed}-${i}`,
          Math.round((0.05 + rand() * 2.1) * 1e4) / 1e4,
          Math.round((0.05 + rand() * 1.2) * 1e4) / 1e4,
          g < 0.3 ? 'length' : g < 0.5 ? 'width' : null,
        );
      });
      const settings: CutLayoutSettings = {
        sawKerfM: rand() * CUT_LAYOUT_LIMITS.sawKerfM.max,
        boardTrimM: rand() * CUT_LAYOUT_LIMITS.boardTrimM.max,
      };
      const result = guillotineLayout(piezas, SHEET, settings);
      expect({ seed, errores: cutLayoutViolations(piezas, SHEET, settings, result) }).toEqual({
        seed,
        errores: [],
      });
    }
  });
});

// --- Proyecto de referencia -------------------------------------------------------------------

const board = (
  id: string,
  name: string,
  thickness: number,
  pricePerM2: number,
  over: Partial<BoardMaterialRef> = {},
): BoardMaterialRef => ({
  id,
  name,
  thickness,
  pricePerM2,
  boardLengthM: 2.75,
  boardWidthM: 1.83,
  hasGrain: false,
  ...over,
});

/** Como el seed: fibrofácil de 3 mm de 2,60 × 1,83 y roble con veta; ordenado por nombre. */
const BOARDS: BoardMaterialRef[] = [
  board('hdf', 'Fibrofácil blanco 3 mm', 0.003, 9_000, { boardLengthM: 2.6 }),
  board('mel', 'Melamina blanca', 0.018, 24_000),
  board('rob', 'Roble', 0.018, 52_000, { hasGrain: true }),
];
const slide = (len: number): HardwareRef => ({
  id: `slide-${Math.round(len * 1000)}`,
  name: `Corredera ${len}`,
  kind: 'slide',
  price: 7_000,
  unit: 'pair',
  lengthM: len,
  family: 'telescopica-45',
  sideClearanceM: 0.0125,
});
const CATALOG: FurnitureCatalog = {
  boards: BOARDS,
  edges: [],
  hardware: [0.3, 0.35, 0.4, 0.45, 0.5, 0.55].map(slide),
};

const cajon = (id: string, height: number): FrontZone => ({ id, height, kind: 'drawer' });

/** Mueble bajo de referencia (spec 003): 0,60 × 0,80 × 0,50 con las puertas de su plantilla. */
function bajo(over: Partial<FurnitureModule> = {}): FurnitureModule {
  const compartments = [
    { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.8 }] },
    { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.8 }] },
  ];
  const mod = normalizeFurnitureModule(
    {
      id: 'bajo',
      type: 'base_cabinet',
      width: 0.6,
      height: 0.8,
      depth: 0.5,
      thickness: 0.018,
      compartments,
      fronts: defaultFrontsForTemplate('base_cabinet', compartments, 0.8),
      hasBackPanel: true,
      posX: 0,
      posZ: 0,
      frameColor: '#8b7355',
      ...over,
    },
    CATALOG,
  );
  // La normalización no lleva el nombre: lo pone el backend desde la fila.
  return { ...mod, name: 'Bajo cocina' };
}

function cajonera(over: Partial<FurnitureModule> = {}): FurnitureModule {
  return normalizeFurnitureModule(
    {
      id: 'cajonera',
      type: 'drawer_unit',
      width: 0.5,
      height: 0.72,
      depth: 0.56,
      thickness: 0.018,
      compartments: [{ id: 'c1', width: 0.5, sections: [{ id: 's1', height: 0.72 }] }],
      hasBackPanel: true,
      posX: 0,
      posZ: 0,
      frameColor: '#8b7355',
      fronts: { c1: [cajon('a', 0.24), cajon('b', 0.24), cajon('c', 0.24)] },
      ...over,
    },
    CATALOG,
  );
}

/** Piezas de entrada del motor de un material, con las mismas reglas que `buildCutLayout`. */
function entradaDe(modules: FurnitureModule[], materialId: string): LayoutPiece[] {
  return modules
    .flatMap((m) => buildCutList(m, CATALOG))
    .filter((p) => p.materialId === materialId)
    .map((p) => ({ ref: `${p.moduleId}:${p.panelId}`, lengthM: p.lengthM, widthM: p.widthM, grain: p.grain }));
}

describe('buildCutLayout', () => {
  const modules = [bajo(), cajonera()];
  const layout = buildCutLayout(modules, CATALOG, SETTINGS);

  it('el mueble bajo y la cajonera dan un grupo por material y el fibrofácil entra en 1 placa', () => {
    expect(layout.groups.map((g) => g.materialId)).toEqual(['hdf', 'mel']);
    expect(layout.groups[0].sheets).toHaveLength(1);
    expect(layout.groups.every((g) => g.unplaced.length === 0)).toBe(true);
  });

  it('cada mueble de referencia, por separado, entra en 1 placa de melamina', () => {
    for (const m of modules) {
      const l = buildCutLayout([m], CATALOG, SETTINGS);
      expect(l.groups.map((g) => g.sheets.length)).toEqual([1, 1]);
    }
  });

  // Las piezas de melamina (con las dos puertas) ocupan el 98 % del área útil de 2,73 × 1,81 de
  // una placa: no caben en una sola y hacen falta 2.
  it('el mueble bajo con sus dos puertas y la cajonera: melamina en 2 placas y fibrofácil en 1', () => {
    expect(layout.groups.map((g) => g.materialId)).toEqual(['hdf', 'mel']);
    expect(layout.groups.map((g) => g.sheets.length)).toEqual([1, 2]);
    expect(layout.groups.every((g) => g.unplaced.length === 0)).toBe(true);
    for (const g of layout.groups) {
      expect(cutLayoutViolations(entradaDe(modules, g.materialId), g.sheet, SETTINGS, g)).toEqual([]);
    }
  });

  it('la placa del fibrofácil es de 2,60 × 1,83 y la melamina de 2,75 × 1,83', () => {
    const [hdf, mel] = layout.groups;
    expect(hdf.sheet).toEqual({ lengthM: 2.6, widthM: 1.83 });
    expect(mel.sheet).toEqual({ lengthM: 2.75, widthM: 1.83 });
    expect(hdf.thicknessM).toBe(0.003);
    expect(mel.thicknessM).toBe(0.018);
  });

  it('cumple los invariantes en cada grupo', () => {
    for (const g of layout.groups) {
      const entrada = entradaDe(modules, g.materialId);
      expect(entrada.length).toBeGreaterThan(0);
      expect(cutLayoutViolations(entrada, g.sheet, SETTINGS, g)).toEqual([]);
    }
  });

  it('numera todas las piezas del grupo de 1 a n en el orden de groupCutList', () => {
    for (const g of layout.groups) {
      const entrada = entradaDe(modules, g.materialId);
      const numeros = Object.values(g.pieceNumbers).sort((a, b) => a - b);
      expect(numeros).toEqual(entrada.map((_, i) => i + 1));
      expect(new Set(Object.keys(g.pieceNumbers))).toEqual(new Set(entrada.map((p) => p.ref)));
    }
    // La primera fila de groupCutList de la melamina lleva el número más bajo.
    const piezas = modules.flatMap((m) => buildCutList(m, CATALOG));
    const primera = groupCutList(piezas, CATALOG).find((r) => r.materialId === 'mel')!;
    const refsPrimera = piezas
      .filter(
        (p) =>
          p.materialId === 'mel' &&
          p.lengthM === primera.lengthM &&
          p.widthM === primera.widthM &&
          p.label === primera.labels[0],
      )
      .map((p) => `${p.moduleId}:${p.panelId}`);
    const mel = layout.groups[1];
    expect(Math.min(...refsPrimera.map((r) => mel.pieceNumbers[r]))).toBe(1);
  });

  it('calcula área de piezas, de placas, aprovechamiento y costo de placas enteras', () => {
    const mel = layout.groups[1];
    const entrada = entradaDe(modules, 'mel');
    const area = entrada.reduce((s, p) => s + p.lengthM * p.widthM, 0);
    expect(mel.piecesAreaM2).toBeCloseTo(area, 9);
    const placas = mel.sheets.length;
    expect(mel.sheetsAreaM2).toBeCloseTo(placas * 2.75 * 1.83, 9);
    expect(mel.yieldPct).toBeCloseTo((area / (placas * 2.75 * 1.83)) * 100, 6);
    expect(layout.groups[0].sheetsCost).toBeCloseTo(2.6 * 1.83 * 9_000, 2);
  });

  it('una placa de melamina blanca a 24.000 ARS/m² cuesta 120.780 en sheetsCost', () => {
    const mel = buildCutLayout([bajo({ fronts: {} })], CATALOG, SETTINGS).groups[1];
    expect(mel.sheets).toHaveLength(1);
    expect(mel.sheetsCost).toBeCloseTo(120_780, 2);
  });

  it('devuelve los ajustes usados', () => {
    expect(layout.settings).toEqual(SETTINGS);
  });

  it('dos llamadas con la misma entrada devuelven el mismo plan', () => {
    expect(buildCutLayout(modules, CATALOG, SETTINGS)).toEqual(layout);
    expect(buildCutLayout([...modules].reverse(), CATALOG, SETTINGS).groups.map((g) => g.sheets)).toEqual(
      layout.groups.map((g) => g.sheets),
    );
  });

  it('sin muebles no hay grupos', () => {
    expect(buildCutLayout([], CATALOG, SETTINGS)).toEqual({ settings: SETTINGS, groups: [] });
  });

  it('una pieza de un material que no está en el catálogo no entra en ningún grupo', () => {
    const fuera = bajo({
      materialConfig: {
        defaultMaterialId: 'borrado',
        overrides: { panels: {}, shelves: {}, compartments: {}, fronts: {} },
      },
    });
    const sin = { ...CATALOG, boards: BOARDS.filter((b) => b.id !== 'rob') };
    const l = buildCutLayout([fuera], sin, SETTINGS);
    expect(l.groups.map((g) => g.materialId)).not.toContain('borrado');
  });

  it('en roble las piezas de veta no se giran y los grupos salen ordenados por nombre', () => {
    const roble = bajo({
      id: 'roble',
      fronts: {},
      materialConfig: {
        defaultMaterialId: 'rob',
        overrides: { panels: {}, shelves: {}, compartments: {}, fronts: {} },
      },
    });
    const l = buildCutLayout([roble, bajo()], CATALOG, SETTINGS);
    expect(l.groups.map((g) => g.materialId)).toEqual(['hdf', 'mel', 'rob']);
    const rob = l.groups[2];
    expect(rob.hasGrain).toBe(true);
    const entrada = entradaDe([roble], 'rob');
    expect(entrada.every((p) => p.grain === 'length')).toBe(true);
    expect(cutLayoutViolations(entrada, rob.sheet, SETTINGS, rob)).toEqual([]);
  });

  it('las puertas de roble del mueble bajo llevan la veta a lo ancho', () => {
    const roble = bajo({
      id: 'roble',
      materialConfig: {
        defaultMaterialId: 'rob',
        overrides: { panels: {}, shelves: {}, compartments: {}, fronts: {} },
      },
    });
    const puertas = buildCutList(roble, CATALOG).filter((p) => p.role === 'door');
    expect(puertas).toHaveLength(2);
    expect(puertas.every((p) => p.grain === 'width')).toBe(true);
  });

  it('usa un motor alternativo si se le pasa', () => {
    const vacio = buildCutLayout([bajo()], CATALOG, SETTINGS, () => ({ sheets: [], unplaced: [] }));
    expect(vacio.groups.every((g) => g.sheets.length === 0 && g.yieldPct === 0 && g.sheetsCost === 0)).toBe(true);
  });

  it('los ajustes por defecto y los límites son los de la especificación', () => {
    expect(DEFAULT_CUT_LAYOUT_SETTINGS).toEqual({ sawKerfM: 0.004, boardTrimM: 0.01 });
    expect(CUT_LAYOUT_LIMITS).toEqual({
      sawKerfM: { min: 0, max: 0.01 },
      boardTrimM: { min: 0, max: 0.05 },
    });
  });
});

// --- Stock de placas y retazos (spec 011) ------------------------------------------------------

/** Stock del caso de referencia: dos retazos de 900 × 600, uno de 1200 × 800 y una placa. */
const STOCK: CutLayoutStock = {
  mel: {
    sheets: 1,
    offcuts: [
      { id: 'r1200', lengthM: 1.2, widthM: 0.8, qty: 1 },
      { id: 'r900', lengthM: 0.9, widthM: 0.6, qty: 2 },
    ],
  },
};

describe('buildCutLayout con stock: caso de referencia de la spec 011', () => {
  const modules = referenceModules();
  const armar = (stock?: CutLayoutStock) =>
    buildCutLayout(modules, ORDER_CATALOG, SETTINGS, undefined, stock);
  const grupo = (stock: CutLayoutStock | undefined, materialId: string) =>
    armar(stock).groups.find((g) => g.materialId === materialId)!;
  const entrada = (materialId: string): LayoutPiece[] =>
    modules
      .flatMap((m) => buildCutList(m, ORDER_CATALOG))
      .filter((p) => p.materialId === materialId)
      .map((p) => ({
        ref: `${p.moduleId}:${p.panelId}`,
        lengthM: p.lengthM,
        widthM: p.widthM,
        grain: p.grain,
      }));

  const retazo900 = {
    source: { kind: 'offcut', offcutId: 'r900' },
    board: { lengthM: 0.9, widthM: 0.6 },
  };

  it('la melamina usa los tres retazos, la placa del stock y una nueva, en ese orden', () => {
    const mel = grupo(STOCK, 'mel');
    expect(mel.sheets.map((s) => ({ source: s.source, board: s.board }))).toEqual([
      retazo900,
      retazo900,
      { source: { kind: 'offcut', offcutId: 'r1200' }, board: { lengthM: 1.2, widthM: 0.8 } },
      { source: { kind: 'stockSheet' }, board: { lengthM: 2.75, widthM: 1.83 } },
      { source: { kind: 'new' }, board: { lengthM: 2.75, widthM: 1.83 } },
    ]);
    expect(mel.sheets.map((s) => s.index)).toEqual([1, 2, 3, 4, 5]);
    expect(mel.sheets.map((s) => s.placements.length)).toEqual([2, 2, 2, 7, 18]);
    expect([mel.newSheets, mel.stockSheetsUsed, mel.offcutsUsed]).toEqual([1, 1, 3]);
    expect(mel.unplaced).toEqual([]);
  });

  it('cada retazo lleva sus piezas y los laterales del bajo entran sin refilar', () => {
    const [a, b, c] = grupo(STOCK, 'mel').sheets;
    const refs = (s: typeof a) => s.placements.map((p) => p.ref).sort();
    const [puertaA, ladoA] = refs(a);
    const [puertaB, ladoB] = refs(b);
    expect([puertaA, puertaB]).toEqual(['bajo:front-c1-z0', 'bajo:front-c2-z0']);
    expect([ladoA, ladoB].sort()).toEqual([
      'cajonera:drawer-c1-z0-side-l',
      'cajonera:drawer-c1-z0-side-r',
    ]);
    expect(a.placements.find((p) => p.ref === puertaA)).toMatchObject({
      rotated: true,
      sizeX: expect.closeTo(0.793, 9),
      sizeY: expect.closeTo(0.393, 9),
    });
    expect(refs(c)).toEqual(['bajo:panel-left', 'bajo:panel-right']);
    expect(Math.min(...c.placements.map((p) => Math.min(p.x, p.y)))).toBe(0);
  });

  it('el área cuenta todo lo usado, el costo solo la placa nueva y la numeración no cambia', () => {
    const mel = grupo(STOCK, 'mel');
    expect(mel.sheetsAreaM2).toBeCloseTo(2 * 2.75 * 1.83 + 2 * 0.9 * 0.6 + 1.2 * 0.8, 9);
    expect(mel.yieldPct).toBeCloseTo((mel.piecesAreaM2 / mel.sheetsAreaM2) * 100, 9);
    expect(mel.sheetsCost).toBeCloseTo(120_780, 2);
    expect(mel.pieceNumbers).toEqual(grupo(undefined, 'mel').pieceNumbers);
  });

  it('el fibrofácil, sin stock, sigue en 1 placa nueva', () => {
    const hdf = grupo(STOCK, 'hdf');
    expect(hdf.sheets.map((s) => s.source)).toEqual([{ kind: 'new' }]);
    expect([hdf.newSheets, hdf.stockSheetsUsed, hdf.offcutsUsed]).toEqual([1, 0, 0]);
  });

  it('con solo la placa entera son las tres de siempre, con la primera del stock', () => {
    const mel = grupo({ mel: { sheets: 1, offcuts: [] } }, 'mel');
    const sinStock = grupo(undefined, 'mel');
    expect(mel.sheets.map((s) => s.source.kind)).toEqual(['stockSheet', 'new', 'new']);
    expect(mel.sheets.map((s) => s.placements.length)).toEqual([7, 17, 7]);
    expect(mel.sheets.map((s) => s.placements)).toEqual(sinStock.sheets.map((s) => s.placements));
    expect([mel.newSheets, mel.stockSheetsUsed, mel.offcutsUsed]).toEqual([2, 1, 0]);
  });

  it('cumple los invariantes con el stock', () => {
    for (const g of armar(STOCK).groups) {
      const piezas = entrada(g.materialId);
      expect(cutLayoutViolations(piezas, g.sheet, SETTINGS, g, STOCK[g.materialId])).toEqual([]);
    }
  });

  it('los invariantes detectan que se use más stock del que hay', () => {
    const mel = grupo(STOCK, 'mel');
    const corto: MaterialStock = { sheets: 0, offcuts: [{ ...STOCK.mel.offcuts[1], qty: 1 }] };
    const errores = cutLayoutViolations(entrada('mel'), mel.sheet, SETTINGS, mel, corto);
    expect(errores.length).toBeGreaterThan(0);
  });
});

describe('guillotineLayout con stock', () => {
  const planConStock = (piezas: LayoutPiece[], stock: MaterialStock) => {
    const result = guillotineLayout(piezas, SHEET, SETTINGS, stock);
    expect(cutLayoutViolations(piezas, SHEET, SETTINGS, result, stock)).toEqual([]);
    return result;
  };

  it('el stock sin piezas se quita y las placas se renumeran', () => {
    const r = planConStock([pieza('a', 1, 0.5)], {
      sheets: 3,
      offcuts: [{ id: 'chico', lengthM: 0.15, widthM: 0.15, qty: 2 }],
    });
    expect(r.sheets).toHaveLength(1);
    expect(r.sheets[0]).toMatchObject({ index: 1, source: { kind: 'stockSheet' } });
  });

  it('un retazo no se refila: entra una pieza de su misma medida', () => {
    const r = planConStock([pieza('a', 0.9, 0.6)], {
      sheets: 0,
      offcuts: [{ id: 'r', lengthM: 0.9, widthM: 0.6, qty: 1 }],
    });
    expect(r.sheets[0].placements[0]).toMatchObject({ x: 0, y: 0 });
    expect(r.unplaced).toEqual([]);
  });

  it('dos piezas de 2740 mm y un solo retazo de 2750: la segunda no se pierde', () => {
    const r = planConStock([pieza('a', 2.74, 1), pieza('b', 2.74, 1)], {
      sheets: 0,
      offcuts: [{ id: 'largo', lengthM: 2.75, widthM: 1, qty: 1 }],
    });
    expect(r.sheets.map((s) => s.placements.map((p) => p.ref))).toEqual([['a']]);
    expect(r.unplaced).toEqual([{ ref: 'b', reason: 'too-large' }]);
  });

  it('una pieza que entra en un retazo no es too-large', () => {
    const r = planConStock([pieza('a', 2.74, 1, 'length')], {
      sheets: 0,
      offcuts: [{ id: 'largo', lengthM: 2.75, widthM: 1, qty: 1 }],
    });
    expect(r.unplaced).toEqual([]);
    expect(r.sheets[0].source).toEqual({ kind: 'offcut', offcutId: 'largo' });
  });
});

describe('cutLayoutPieces', () => {
  it('indexa todas las piezas por ref con el nombre del mueble y las medidas de corte', () => {
    const modules = [bajo(), { ...cajonera(), name: null }];
    const piezas = cutLayoutPieces(modules, CATALOG);
    const esperadas = modules.flatMap((m) => buildCutList(m, CATALOG));
    expect(Object.keys(piezas)).toHaveLength(esperadas.length);
    const lateral = piezas['bajo:panel-left'];
    expect(lateral).toMatchObject({
      moduleId: 'bajo',
      moduleName: 'Bajo cocina',
      panelId: 'panel-left',
      label: 'Lateral I',
      grain: null,
    });
    const cut = esperadas.find((p) => p.moduleId === 'bajo' && p.panelId === 'panel-left')!;
    expect([lateral.lengthM, lateral.widthM, lateral.thicknessM]).toEqual([
      cut.lengthM,
      cut.widthM,
      cut.thicknessM,
    ]);
    // Sin nombre, se rotula con la plantilla.
    expect(piezas['cajonera:panel-left'].moduleName).toBe('Cajonera');
  });
});

describe('furnitureDisplayNames', () => {
  it('respeta el nombre explícito', () => {
    expect(furnitureDisplayNames([bajo()])).toEqual({ bajo: 'Bajo cocina' });
  });

  it('un nombre en blanco toma la etiqueta de la plantilla, sin número si es único', () => {
    const names = furnitureDisplayNames([{ ...bajo(), name: '  ' }, { ...cajonera(), name: null }]);
    expect(names).toEqual({ bajo: 'Mueble bajo', cajonera: 'Cajonera' });
  });

  it('numera en orden los muebles sin nombre del mismo tipo', () => {
    const a = { ...bajo(), id: 'a', name: '' };
    const b = { ...bajo(), id: 'b', name: null };
    const c = { ...bajo(), id: 'c', name: 'Mío' };
    expect(furnitureDisplayNames([a, c, b])).toEqual({
      a: 'Mueble bajo 1',
      c: 'Mío',
      b: 'Mueble bajo 2',
    });
  });
});
