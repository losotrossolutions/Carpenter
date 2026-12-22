import {
  buildCutList,
  EDGE_WASTE_PER_EDGE_M,
  edgeBandingMeters,
  edgeBandingMetersById,
  labelForPanel,
} from './cutList';
import { buildFurniturePanels } from './geometry';
import { resolveBoardMaterialId } from './materials';
import { DEFAULT_CONSTRUCTION } from './types';
import type { BoardMaterialRef, EdgeConfig, FurnitureCatalog, FurnitureModule } from './types';

const BOARDS: BoardMaterialRef[] = [
  { id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 24_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
  { id: 'mat-b', name: 'Roble', thickness: 0.018, pricePerM2: 40_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
];
const CATALOG: FurnitureCatalog = { boards: BOARDS, edges: [], hardware: [] };

const PVC2 = 'pvc-2';
const PVC04 = 'pvc-04';
const CON_CANTOS: FurnitureCatalog = {
  boards: BOARDS,
  hardware: [],
  edges: [
    { id: PVC2, name: 'PVC 2 mm', thickness: 0.002, discount: true, pricePerMeter: 1_000 },
    { id: PVC04, name: 'PVC 0,4 mm', thickness: 0.0004, discount: false, pricePerMeter: 400 },
  ],
};

/** Mueble con la config de cantos dada ya normalizada. */
function conCantos(edgeConfig: EdgeConfig, base: FurnitureModule = referencia()): FurnitureModule {
  return { ...base, edgeConfig };
}

/** Mueble de referencia: bajo 0,60 × 0,80 × 0,50, 18 mm, 2 vanos de 0,30, con fondo. */
function referencia(over: Partial<FurnitureModule> = {}): FurnitureModule {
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

const conEstante = (): FurnitureModule =>
  referencia({
    compartments: [
      {
        id: 'c1',
        width: 0.3,
        sections: [
          { id: 's1', height: 0.4 },
          { id: 's1b', height: 0.4 },
        ],
      },
      { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.8 }] },
    ],
  });

describe('buildCutList', () => {
  it('devuelve las piezas del mueble de referencia con medidas exactas', () => {
    const esperado = [
      ['panel-left', 'sideLeft', 'Lateral I', 0.8, 0.497],
      ['panel-right', 'sideRight', 'Lateral D', 0.8, 0.497],
      ['panel-bottom', 'bottom', 'Base', 0.564, 0.497],
      ['panel-top', 'top', 'Tapa', 0.564, 0.497],
      ['panel-back', 'back', 'Fondo', 0.6, 0.8],
      ['separator-1', 'divider', 'Tabique 1', 0.764, 0.497],
    ];
    const piezas = buildCutList(referencia(), CATALOG);
    expect(piezas.map((p) => [p.panelId, p.role, p.label, p.lengthM, p.widthM])).toEqual(esperado);
    for (const p of piezas) {
      expect(p.moduleId).toBe('m1');
      expect(p.thicknessM).toBe(p.role === 'back' ? 0.003 : 0.018);
      expect(p.materialId).toBe('mat-a');
      expect('notes' in p).toBe(false);
    }
  });

  it('calcula el área de UNA cara por pieza y 2,215524 m² en total', () => {
    const piezas = buildCutList(referencia(), CATALOG);
    expect(piezas.map((p) => p.areaM2)).toEqual([0.3976, 0.3976, 0.280308, 0.280308, 0.48, 0.379708]);
    const total = piezas.reduce((s, p) => s + p.areaM2, 0);
    expect(total).toBeCloseTo(2.215524, 10);
  });

  it('sin fondo no hay panel-back', () => {
    const ids = buildCutList(referencia({ hasBackPanel: false }), CATALOG).map((p) => p.panelId);
    expect(ids).not.toContain('panel-back');
    expect(ids).toHaveLength(5);
  });

  it('no incluye volúmenes compartmentHit', () => {
    const piezas = buildCutList(conEstante(), CATALOG);
    expect(piezas.some((p) => p.role === 'compartmentHit')).toBe(false);
    expect(piezas.some((p) => p.panelId.startsWith('comp-hit'))).toBe(false);
  });

  it('incluye la balda entre secciones con su etiqueta', () => {
    const balda = buildCutList(conEstante(), CATALOG).find((p) => p.panelId === 'shelf-b0-c1');
    expect(balda?.label).toBe('Balda');
    expect(balda?.role).toBe('shelf');
    expect(balda?.thicknessM).toBe(0.018);
  });

  it('aplica el override de material por panel (lateral y tabique)', () => {
    const mod = referencia();
    mod.materialConfig!.overrides.panels = { 'panel-left': 'mat-b', 'separator-1': 'mat-b' };
    const mats = Object.fromEntries(buildCutList(mod, CATALOG).map((p) => [p.panelId, p.materialId]));
    expect(mats['panel-left']).toBe('mat-b');
    expect(mats['separator-1']).toBe('mat-b');
    expect(mats['panel-right']).toBe('mat-a');
    expect(mats['panel-top']).toBe('mat-a');
  });

  it('aplica el override de material por balda', () => {
    const mod = conEstante();
    mod.materialConfig!.overrides.shelves = { 'shelf-b0-c1': 'mat-b' };
    const piezas = buildCutList(mod, CATALOG);
    expect(piezas.find((p) => p.panelId === 'shelf-b0-c1')?.materialId).toBe('mat-b');
    expect(piezas.find((p) => p.panelId === 'panel-left')?.materialId).toBe('mat-a');
  });

  it('el override de vano solo afecta al compartmentHit, no a ninguna pieza del despiece', () => {
    const mod = conEstante();
    mod.materialConfig!.overrides.compartments = { c1: 'mat-b' };
    const hit = buildFurniturePanels(mod).find((p) => p.id === 'comp-hit-s0-c1')!;
    expect(resolveBoardMaterialId(mod, hit, CATALOG)).toBe('mat-b');
    const base = buildCutList(conEstante(), CATALOG).map((p) => [p.panelId, p.materialId]);
    expect(buildCutList(mod, CATALOG).map((p) => [p.panelId, p.materialId])).toEqual(base);
    expect(buildCutList(mod, CATALOG).every((p) => p.materialId === 'mat-a')).toBe(true);
  });
});

/** Referencia con una balda por vano (2 vanos de 0,30). */
const conBaldas = (): FurnitureModule =>
  referencia({
    compartments: [
      {
        id: 'c1',
        width: 0.3,
        sections: [
          { id: 's1', height: 0.382 },
          { id: 's1b', height: 0.382 },
        ],
      },
      {
        id: 'c2',
        width: 0.3,
        sections: [
          { id: 's2', height: 0.382 },
          { id: 's2b', height: 0.382 },
        ],
      },
    ],
  });

describe('despiece con baldas y ranura', () => {
  it('lista todas las piezas y las dos baldas miden 0,272 × 0,477', () => {
    const piezas = buildCutList(conBaldas(), CATALOG);
    expect(piezas.map((p) => p.panelId)).toEqual([
      'panel-left',
      'panel-right',
      'panel-bottom',
      'panel-top',
      'panel-back',
      'separator-1',
      'shelf-b0-c1',
      'shelf-b0-c2',
    ]);
    for (const id of ['shelf-b0-c1', 'shelf-b0-c2']) {
      const b = piezas.find((p) => p.panelId === id)!;
      expect([b.lengthM, b.widthM, b.thicknessM]).toEqual([0.272, 0.477, 0.018]);
    }
  });

  it('con 3 vanos de 0,20 las baldas miden 0,172, 0,181 y 0,172 de largo', () => {
    const tercios = ['c1', 'c2', 'c3'].map((id) => ({
      id,
      width: 0.2,
      sections: [
        { id: `${id}a`, height: 0.382 },
        { id: `${id}b`, height: 0.382 },
      ],
    }));
    const piezas = buildCutList(referencia({ compartments: tercios }), CATALOG);
    const largos = piezas.filter((p) => p.role === 'shelf').map((p) => p.lengthM);
    expect(largos).toEqual([0.172, 0.181, 0.172]);
  });

  const construccion = (type: 'none' | 'nailed' | 'grooved'): FurnitureModule =>
    referencia({
      construction: { ...DEFAULT_CONSTRUCTION, back: { ...DEFAULT_CONSTRUCTION.back, type } },
    });

  it('sin trasera no hay panel-back y los laterales tienen 0,5 de fondo', () => {
    const piezas = buildCutList(construccion('none'), CATALOG);
    expect(piezas.some((p) => p.role === 'back')).toBe(false);
    expect(piezas.find((p) => p.panelId === 'panel-left')?.widthM).toBe(0.5);
  });

  it('con trasera en ranura ajusta las medidas y anota la ranura en 4 piezas', () => {
    const piezas = buildCutList(construccion('grooved'), CATALOG);
    const por = Object.fromEntries(piezas.map((p) => [p.panelId, p]));
    expect([por['panel-back'].lengthM, por['panel-back'].widthM]).toEqual([0.58, 0.78]);
    expect(por['panel-back'].thicknessM).toBe(0.003);
    expect([por['panel-left'].lengthM, por['panel-left'].widthM]).toEqual([0.8, 0.5]);
    expect(por['separator-1'].widthM).toBe(0.482);
    const nota = ['Ranura trasera 8 mm a 15 mm del canto'];
    const conNota = piezas.filter((p) => p.notes).map((p) => p.panelId);
    expect(conNota).toEqual(['panel-left', 'panel-right', 'panel-bottom', 'panel-top']);
    for (const id of conNota) expect(por[id].notes).toEqual(nota);
  });

  it('la trasera en ranura mide (0,564 + 0,016) × (0,764 + 0,016) de largo × ancho', () => {
    const fondo = buildCutList(construccion('grooved'), CATALOG).find((p) => p.role === 'back')!;
    expect(fondo.lengthM).toBe(0.58);
    expect(fondo.widthM).toBe(0.78);
  });

  it('la trasera clavada no lleva observaciones', () => {
    const piezas = buildCutList(construccion('nailed'), CATALOG);
    expect(piezas.some((p) => 'notes' in p)).toBe(false);
  });

  it('usa coma decimal y un decimal en las observaciones', () => {
    const mod = referencia({
      construction: {
        back: { type: 'grooved', thickness: 0.003, grooveDepth: 0.0085, grooveOffset: 0.012 },
        shelves: DEFAULT_CONSTRUCTION.shelves,
        fronts: DEFAULT_CONSTRUCTION.fronts,
        drawers: DEFAULT_CONSTRUCTION.drawers,
      },
    });
    const lateral = buildCutList(mod, CATALOG)[0];
    expect(lateral.notes).toEqual(['Ranura trasera 8,5 mm a 12 mm del canto']);
  });

  it('ninguna medida tiene más de 4 decimales (módulos pseudoaleatorios)', () => {
    let a = 987_654;
    const rand = (): number => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const types = ['none', 'nailed', 'grooved'] as const;
    const decimales = (n: number): number => Math.abs(Math.round(n * 1e4) / 1e4 - n);
    for (let i = 0; i < 300; i++) {
      const n = 1 + Math.floor(rand() * 4);
      const W = 0.4 + rand() * 1.8;
      const mod = referencia({
        width: W,
        height: 0.4 + rand() * 1.8,
        depth: 0.2 + rand() * 0.7,
        thickness: 0.012 + rand() * 0.012,
        compartments: Array.from({ length: n }, (_, k) => ({
          id: `c${k}`,
          width: W / n,
          sections: [
            { id: `a${k}`, height: 0.3 },
            { id: `b${k}`, height: 0.3 },
          ],
        })),
        construction: {
          back: {
            type: types[i % 3],
            thickness: 0.002 + rand() * 0.018,
            grooveDepth: 0.002 + rand() * 0.013,
            grooveOffset: rand() * 0.05,
          },
          shelves: { frontSetback: rand() * 0.1, widthClearance: rand() * 0.005 },
          fronts: { gap: 0.003 },

          drawers: { heightReduction: 0.06 },
        },
      });
      mod.edgeConfig = {
        defaultEdgeBandingId: rand() > 0.3 ? PVC2 : PVC04,
        overrides: rand() > 0.5 ? { 'panel-left': { A1: PVC04, A2: PVC2, L2: PVC2 } } : {},
      };
      for (const p of buildCutList(mod, CON_CANTOS)) {
        const medidas = [p.lengthM, p.widthM, p.finishedLengthM, p.finishedWidthM, p.thicknessM];
        for (const v of medidas) expect(decimales(v)).toBeLessThan(1e-12);
        expect(decimales(edgeBandingMeters(p))).toBeLessThan(1e-12);
      }
    }
  });
});

describe('labelForPanel', () => {
  it('etiqueta cada rol', () => {
    const etiquetas = buildFurniturePanels(conEstante()).map((p) => [p.id, labelForPanel(p)]);
    expect(etiquetas).toContainEqual(['panel-left', 'Lateral I']);
    expect(etiquetas).toContainEqual(['panel-right', 'Lateral D']);
    expect(etiquetas).toContainEqual(['panel-top', 'Tapa']);
    expect(etiquetas).toContainEqual(['panel-bottom', 'Base']);
    expect(etiquetas).toContainEqual(['panel-back', 'Fondo']);
    expect(etiquetas).toContainEqual(['separator-1', 'Tabique 1']);
    expect(etiquetas).toContainEqual(['shelf-b0-c1', 'Balda']);
    expect(etiquetas).toContainEqual(['comp-hit-s0-c1', 'comp-hit-s0-c1']);
  });
});

describe('tapacantos y medida de corte', () => {
  const lateral = (piezas: ReturnType<typeof buildCutList>) =>
    piezas.find((p) => p.panelId === 'panel-left')!;

  it('sin tapacanto la medida de corte es la final y no hay metros', () => {
    for (const p of buildCutList(referencia(), CON_CANTOS)) {
      expect([p.lengthM, p.widthM]).toEqual([p.finishedLengthM, p.finishedWidthM]);
      expect(p.edges).toEqual({ L1: null, L2: null, A1: null, A2: null });
      expect(edgeBandingMeters(p)).toBe(0);
    }
  });

  it('lateral de referencia con PVC 2 mm en L1: corte 0,800 × 0,495, final 0,800 × 0,497, 0,83 m', () => {
    const mod = conCantos({ defaultEdgeBandingId: PVC2, overrides: {} });
    const p = lateral(buildCutList(mod, CON_CANTOS));
    expect([p.lengthM, p.widthM]).toEqual([0.8, 0.495]);
    expect([p.finishedLengthM, p.finishedWidthM]).toEqual([0.8, 0.497]);
    expect(p.edges.L1).toBe(PVC2);
    expect(EDGE_WASTE_PER_EDGE_M).toBe(0.03);
    expect(edgeBandingMeters(p)).toBe(0.83);
    expect(p.areaM2).toBe(0.396);
  });

  it('con PVC 0,4 mm (sin descuento) la medida de corte es igual a la final', () => {
    const mod = conCantos({ defaultEdgeBandingId: PVC04, overrides: {} });
    const p = lateral(buildCutList(mod, CON_CANTOS));
    expect([p.lengthM, p.widthM]).toEqual([0.8, 0.497]);
    expect(edgeBandingMeters(p)).toBe(0.83);
  });

  it('la balda lleva el canto en su frente de 0,272: corte 0,272 × 0,475 y 0,302 m', () => {
    const mod = conCantos({ defaultEdgeBandingId: PVC2, overrides: {} }, conBaldas());
    const b = buildCutList(mod, CON_CANTOS).find((p) => p.panelId === 'shelf-b0-c1')!;
    expect([b.finishedLengthM, b.finishedWidthM]).toEqual([0.272, 0.477]);
    expect([b.lengthM, b.widthM]).toEqual([0.272, 0.475]);
    expect(edgeBandingMeters(b)).toBe(0.302);
  });

  it('con los cuatro lados: descuenta 2 mm por lado y suma los cuatro perímetros', () => {
    const lados = { L1: PVC2, L2: PVC2, A1: PVC2, A2: PVC2 };
    const mod = conCantos({ defaultEdgeBandingId: null, overrides: { 'panel-left': lados } });
    const p = lateral(buildCutList(mod, CON_CANTOS));
    expect([p.lengthM, p.widthM]).toEqual([0.796, 0.493]);
    expect(edgeBandingMeters(p)).toBe(2.714);
  });

  it('una excepción null quita el canto que daría el defecto', () => {
    const mod = conCantos({
      defaultEdgeBandingId: PVC2,
      overrides: { 'panel-left': { L1: null } },
    });
    const piezas = buildCutList(mod, CON_CANTOS);
    expect(lateral(piezas).edges.L1).toBeNull();
    expect(lateral(piezas).widthM).toBe(0.497);
    expect(piezas.find((p) => p.panelId === 'panel-right')!.edges.L1).toBe(PVC2);
  });

  it('el defecto aplica L1 a laterales, base, tapa y tabique; la trasera queda sin canto', () => {
    const mod = conCantos({ defaultEdgeBandingId: PVC2, overrides: {} });
    for (const p of buildCutList(mod, CON_CANTOS)) {
      expect(p.edges).toEqual({ L1: p.role === 'back' ? null : PVC2, L2: null, A1: null, A2: null });
    }
  });

  it('la trasera no lleva canto aunque el mueble tenga uno por defecto', () => {
    const mod = conCantos({ defaultEdgeBandingId: PVC2, overrides: {} });
    const fondo = buildCutList(mod, CON_CANTOS).find((p) => p.role === 'back')!;
    expect(edgeBandingMeters(fondo)).toBe(0);
    expect([fondo.lengthM, fondo.widthM]).toEqual([0.6, 0.8]);
  });

  it('un lateral con tipos mezclados agrupa los metros y el total es la suma de los grupos', () => {
    const mod = conCantos({
      defaultEdgeBandingId: PVC2,
      overrides: { 'panel-left': { A1: PVC04 } },
    });
    const p = lateral(buildCutList(mod, CON_CANTOS));
    expect([p.lengthM, p.widthM]).toEqual([0.8, 0.495]);
    const grupos = edgeBandingMetersById(p);
    expect(grupos).toEqual({ [PVC2]: 0.83, [PVC04]: 0.527 });
    expect(edgeBandingMeters(p)).toBe(1.357);
  });
});

describe('buildCutList: veta', () => {
  const CON_VETA: FurnitureCatalog = {
    // El roble va primero: es el material de la trasera (el primero del catálogo).
    boards: [{ ...BOARDS[1], hasGrain: true }, BOARDS[0]],
    edges: [],
    hardware: [],
  };
  const conPuerta = (materialId: string): FurnitureModule =>
    referencia({
      materialConfig: {
        defaultMaterialId: materialId,
        overrides: { panels: {}, shelves: {}, compartments: {}, fronts: {} },
      },
      fronts: { c1: [{ id: 'z1', height: 0.8, kind: 'door', hinge: 'left' }] },
    });

  it('en roble los laterales llevan veta a lo largo y la puerta y la trasera a lo ancho', () => {
    const piezas = buildCutList(conPuerta('mat-b'), CON_VETA);
    const grain = (role: string) => piezas.filter((p) => p.role === role).map((p) => p.grain);
    expect(grain('sideLeft')).toEqual(['length']);
    expect(grain('sideRight')).toEqual(['length']);
    expect(grain('bottom')).toEqual(['length']);
    expect(grain('door')).toEqual(['width']);
    expect(grain('back')).toEqual(['width']);
  });

  it('en melamina blanca sin veta, todas las piezas dan null', () => {
    const piezas = buildCutList(conPuerta('mat-a'), CON_VETA);
    expect(piezas.some((p) => p.role === 'door')).toBe(true);
    expect(piezas.filter((p) => p.role !== 'back').every((p) => p.grain === null)).toBe(true);
  });
});
