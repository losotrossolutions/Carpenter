import { calculateFurnitureCost, roundMoney } from './cost';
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

describe('calculateFurnitureCost', () => {
  it('cobra el área de UNA cara × precio, no el doble (24.000 → 53.172,576)', () => {
    const cost = calculateFurnitureCost(referencia(), CATALOG);
    expect(cost.total).toBeCloseTo(53_172.576, 6);
    expect(cost.total).not.toBeCloseTo(2 * 53_172.576, 0);
    expect(roundMoney(cost.total)).toBe(53_172.58);
  });

  it('costea cada pieza con su área y su precio', () => {
    const { lines } = calculateFurnitureCost(referencia(), CATALOG);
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
    const { total, lines } = calculateFurnitureCost(mod, CATALOG);
    expect(lines[0].cost).toBeCloseTo(15_904, 6);
    expect(total).toBeCloseTo(53_172.576 + 0.3976 * 16_000, 6);
  });

  it('con un material desconocido el nombre es «—» y el precio 0', () => {
    const mod = referencia();
    mod.materialConfig!.overrides.panels = { 'panel-left': 'fantasma' };
    const l = calculateFurnitureCost(mod, CATALOG).lines[0];
    expect(l.materialName).toBe('—');
    expect(l.unitPricePerM2).toBe(0);
    expect(l.cost).toBe(0);
  });

  it('sin fondo no suma el panel-back', () => {
    const { lines, total } = calculateFurnitureCost(referencia({ hasBackPanel: false }), CATALOG);
    expect(lines.some((l) => l.panelId === 'panel-back')).toBe(false);
    expect(total).toBeCloseTo(1.746 * 24_000, 6);
  });
});

describe('costo de la trasera', () => {
  it('usa el precio del material de 3 mm para el fondo', () => {
    const catalog: FurnitureCatalog = {
      boards: [{ id: 'hdf', name: 'Fibrofácil', thickness: 0.003, pricePerM2: 6_000 }, ...BOARDS],
      edges: [],
    };
    const { lines, total } = calculateFurnitureCost(referencia(), catalog);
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
