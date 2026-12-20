import { buildCutList, labelForPanel } from './cutList';
import { buildFurniturePanels } from './geometry';
import { resolveBoardMaterialId } from './materials';
import { DEFAULT_CONSTRUCTION } from './types';
import type { BoardMaterialRef, FurnitureCatalog, FurnitureModule } from './types';

const BOARDS: BoardMaterialRef[] = [
  { id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 24_000 },
  { id: 'mat-b', name: 'Roble', thickness: 0.018, pricePerM2: 40_000 },
];
const CATALOG: FurnitureCatalog = { boards: BOARDS, edges: [] };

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
      ['panel-back', 'back', 'Fondo', 0.8, 0.6],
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
  it('lista todas las piezas y las dos baldas miden 0,477 × 0,272', () => {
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
      expect([b.lengthM, b.widthM, b.thicknessM]).toEqual([0.477, 0.272, 0.018]);
    }
  });

  it('con 3 vanos de 0,20 las baldas miden 0,172, 0,181 y 0,172 de ancho', () => {
    const tercios = ['c1', 'c2', 'c3'].map((id) => ({
      id,
      width: 0.2,
      sections: [
        { id: `${id}a`, height: 0.382 },
        { id: `${id}b`, height: 0.382 },
      ],
    }));
    const piezas = buildCutList(referencia({ compartments: tercios }), CATALOG);
    const anchos = piezas.filter((p) => p.role === 'shelf').map((p) => p.widthM);
    expect(anchos).toEqual([0.172, 0.181, 0.172]);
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
    expect([por['panel-back'].lengthM, por['panel-back'].widthM]).toEqual([0.78, 0.58]);
    expect(por['panel-back'].thicknessM).toBe(0.003);
    expect([por['panel-left'].lengthM, por['panel-left'].widthM]).toEqual([0.8, 0.5]);
    expect(por['separator-1'].widthM).toBe(0.482);
    const nota = ['Ranura trasera 8 mm a 15 mm del canto'];
    const conNota = piezas.filter((p) => p.notes).map((p) => p.panelId);
    expect(conNota).toEqual(['panel-left', 'panel-right', 'panel-bottom', 'panel-top']);
    for (const id of conNota) expect(por[id].notes).toEqual(nota);
  });

  it('la trasera en ranura mide (0,564 + 0,016) × (0,764 + 0,016)', () => {
    const fondo = buildCutList(construccion('grooved'), CATALOG).find((p) => p.role === 'back')!;
    expect(fondo.lengthM).toBe(0.78);
    expect(fondo.widthM).toBe(0.58);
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
        },
      });
      for (const p of buildCutList(mod, CATALOG)) {
        for (const v of [p.lengthM, p.widthM, p.thicknessM]) expect(decimales(v)).toBeLessThan(1e-12);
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
