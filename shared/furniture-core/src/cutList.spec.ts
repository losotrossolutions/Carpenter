import { buildCutList, labelForPanel } from './cutList';
import { buildFurniturePanels } from './geometry';
import { resolveBoardMaterialId } from './materials';
import type { BoardMaterialRef, FurnitureModule } from './types';

const CATALOG: BoardMaterialRef[] = [
  { id: 'mat-a', name: 'Melamina blanca', pricePerM2: 24_000 },
  { id: 'mat-b', name: 'Roble', pricePerM2: 40_000 },
];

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
      ['panel-left', 'sideLeft', 'Lateral I', 0.8, 0.5],
      ['panel-right', 'sideRight', 'Lateral D', 0.8, 0.5],
      ['panel-bottom', 'bottom', 'Base', 0.564, 0.5],
      ['panel-top', 'top', 'Tapa', 0.564, 0.5],
      ['panel-back', 'back', 'Fondo', 0.764, 0.564],
      ['separator-1', 'divider', 'Tabique 1', 0.764, 0.482],
    ];
    const piezas = buildCutList(referencia(), CATALOG);
    expect(piezas.map((p) => [p.panelId, p.role, p.label, p.lengthM, p.widthM])).toEqual(esperado);
    for (const p of piezas) {
      expect(p.moduleId).toBe('m1');
      expect(p.thicknessM).toBe(0.018);
      expect(p.materialId).toBe('mat-a');
    }
  });

  it('calcula el área de UNA cara por pieza y 2,163144 m² en total', () => {
    const piezas = buildCutList(referencia(), CATALOG);
    expect(piezas.map((p) => p.areaM2)).toEqual([0.4, 0.4, 0.282, 0.282, 0.430896, 0.368248]);
    const total = piezas.reduce((s, p) => s + p.areaM2, 0);
    expect(total).toBeCloseTo(2.163144, 10);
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
