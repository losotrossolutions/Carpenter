import { calculateFurnitureCost, roundMoney, type BoardCostLine, type FurnitureCost } from './cost';
import type { BoardMaterialRef, FurnitureCatalog, FurnitureModule } from './types';

const BOARDS: BoardMaterialRef[] = [
  { id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 24_000 },
  { id: 'mat-b', name: 'Roble', thickness: 0.018, pricePerM2: 40_000 },
];
const CATALOG: FurnitureCatalog = { boards: BOARDS, edges: [], hardware: [] };
const PVC2 = 'pvc-2';
const PVC04 = 'pvc-04';
const CON_CANTOS: FurnitureCatalog = {
  boards: BOARDS,
  hardware: [],
  edges: [
    { id: PVC2, name: 'PVC 2 mm', thickness: 0.002, discount: true, pricePerMeter: 1_250.5 },
    { id: PVC04, name: 'PVC 0,4 mm', thickness: 0.0004, discount: false, pricePerMeter: 400 },
  ],
};

/** Costo con solo las líneas de tablero (sin tapacantos) para tipar sus campos. */
function costo(
  mod: FurnitureModule,
  catalog: FurnitureCatalog,
): Omit<FurnitureCost, 'lines'> & { lines: BoardCostLine[] } {
  const c = calculateFurnitureCost(mod, catalog);
  return { ...c, lines: c.lines.filter((l): l is BoardCostLine => l.kind === 'board') };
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

describe('calculateFurnitureCost', () => {
  it('cobra el área de UNA cara × precio, no el doble (24.000 → 53.172,576)', () => {
    const cost = costo(referencia(), CATALOG);
    expect(cost.total).toBeCloseTo(53_172.576, 6);
    expect(cost.total).not.toBeCloseTo(2 * 53_172.576, 0);
    expect(roundMoney(cost.total)).toBe(53_172.58);
  });

  it('costea cada pieza con su área y su precio', () => {
    const { lines } = costo(referencia(), CATALOG);
    expect(lines.map((l) => l.panelId)).toEqual([
      'panel-left',
      'panel-right',
      'panel-bottom',
      'panel-top',
      'panel-back',
      'separator-1',
    ]);
    expect(lines[0].cost).toBeCloseTo(9_542.4, 6);
    expect(lines[0].unitPricePerM2).toBe(24_000);
    expect(lines[0].materialName).toBe('Melamina blanca');
    expect(lines[4].cost).toBeCloseTo(11_520, 6);
  });

  it('usa el precio del material de cada override', () => {
    const mod = referencia();
    mod.materialConfig!.overrides.panels = { 'panel-left': 'mat-b' };
    const { total, lines } = costo(mod, CATALOG);
    expect(lines[0].cost).toBeCloseTo(15_904, 6);
    expect(total).toBeCloseTo(53_172.576 + 0.3976 * 16_000, 6);
  });

  it('con un material desconocido el nombre es «—» y el precio 0', () => {
    const mod = referencia();
    mod.materialConfig!.overrides.panels = { 'panel-left': 'fantasma' };
    const l = costo(mod, CATALOG).lines[0];
    expect(l.materialName).toBe('—');
    expect(l.unitPricePerM2).toBe(0);
    expect(l.cost).toBe(0);
  });

  it('sin fondo no suma el panel-back', () => {
    const { lines, total } = costo(referencia({ hasBackPanel: false }), CATALOG);
    expect(lines.some((l) => l.panelId === 'panel-back')).toBe(false);
    expect(total).toBeCloseTo(1.746 * 24_000, 6);
  });
});

describe('costo de la trasera', () => {
  it('usa el precio del material de 3 mm para el fondo', () => {
    const catalog: FurnitureCatalog = {
      boards: [{ id: 'hdf', name: 'Fibrofácil', thickness: 0.003, pricePerM2: 6_000 }, ...BOARDS],
      edges: [],
      hardware: [],
    };
    const { lines, total } = costo(referencia(), catalog);
    const fondo = lines.find((l) => l.panelId === 'panel-back')!;
    expect(fondo.materialName).toBe('Fibrofácil');
    expect(fondo.cost).toBeCloseTo(0.48 * 6_000, 6);
    expect(total).toBeCloseTo(53_172.576 - 0.48 * 24_000 + 0.48 * 6_000, 6);
  });
});

describe('roundMoney', () => {
  it('redondea el medio centavo hacia arriba', () => {
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(2.675)).toBe(2.68);
    expect(roundMoney(0.125)).toBe(0.13);
  });

  it('redondea normalmente el resto de casos', () => {
    expect(roundMoney(1.004)).toBe(1);
    expect(roundMoney(10)).toBe(10);
    expect(roundMoney(53_172.576)).toBe(53_172.58);
  });
});

describe('costo de los tapacantos', () => {
  it('sin tapacantos no hay líneas de tapacanto y el total no cambia', () => {
    const c = calculateFurnitureCost(referencia(), CON_CANTOS);
    expect(c.lines.every((l) => l.kind === 'board')).toBe(true);
    expect(c.total).toBeCloseTo(53_172.576, 6);
  });

  it('el lateral de referencia con PVC 2 mm en L1 cuesta 0,83 m × precio y su tablero, el corte', () => {
    const mod = referencia({ edgeConfig: { defaultEdgeBandingId: PVC2, overrides: {} } });
    const { lines } = calculateFurnitureCost(mod, CON_CANTOS);
    const i = lines.findIndex((l) => l.panelId === 'panel-left');
    const tablero = lines[i];
    const canto = lines[i + 1];
    expect(tablero.kind).toBe('board');
    // 0,800 × 0,495 (medida de corte) × 24.000
    expect(tablero.cost).toBeCloseTo(0.396 * 24_000, 6);
    expect(canto).toMatchObject({
      kind: 'edge',
      panelId: 'panel-left',
      edgeBandingId: PVC2,
      edgeBandingName: 'PVC 2 mm',
      meters: 0.83,
      unitPricePerMeter: 1_250.5,
    });
    expect(canto.cost).toBe(1_037.915);
  });

  it('agrega una línea por pieza y tipo de tapacanto, y el total es la suma de todas', () => {
    const mod = referencia({
      edgeConfig: {
        defaultEdgeBandingId: PVC2,
        overrides: { 'panel-left': { A1: PVC04 } },
      },
    });
    const { lines, total } = calculateFurnitureCost(mod, CON_CANTOS);
    const delLateral = lines.filter((l) => l.panelId === 'panel-left');
    expect(delLateral.map((l) => l.kind)).toEqual(['board', 'edge', 'edge']);
    const metros = lines.filter((l) => l.kind === 'edge').map((l) => (l.kind === 'edge' ? l.meters : 0));
    expect(metros).toEqual([0.83, 0.527, 0.83, 0.594, 0.594, 0.794]);
    expect(total).toBeCloseTo(
      lines.reduce((s, l) => s + l.cost, 0),
      9,
    );
  });
});
