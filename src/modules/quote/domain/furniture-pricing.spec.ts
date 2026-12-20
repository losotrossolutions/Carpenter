import { Prisma } from '@prisma/client';
import { calculateFurnitureCost, roundMoney } from '@core/cost';
import { normalizeFurnitureModule } from '@core/structure';
import type { FurnitureCatalog, FurnitureModule } from '@core/types';
import { computeFurniturePricing } from './furniture-pricing';

const MAT_A = '33333333-3333-4333-8333-333333333333';
const MAT_B = '44444444-4444-4444-8444-444444444444';
const MAT_HDF = '55555555-5555-4555-8555-555555555555';

function mod(over: Partial<FurnitureModule> = {}, id = 'f1'): FurnitureModule {
  return {
    id,
    type: 'base_cabinet',
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    compartments: [
      { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.764 }] },
      { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.764 }] },
    ],
    materialConfig: {
      defaultMaterialId: MAT_A,
      overrides: { panels: {}, shelves: {}, compartments: {} },
    },
    ...over,
  };
}

function materials(priceA: string, priceB = '1000') {
  return [
    { id: MAT_A, name: 'Melamina', thickness: 0.018, price: new Prisma.Decimal(priceA) },
    { id: MAT_B, name: 'MDF', thickness: 0.018, price: new Prisma.Decimal(priceB) },
  ];
}

function catalogOf(ms: ReturnType<typeof materials>): FurnitureCatalog {
  return {
    boards: ms.map((m) => ({
      id: m.id,
      name: m.name,
      thickness: m.thickness,
      pricePerM2: Number(m.price),
    })),
    edges: [],
  };
}

describe('computeFurniturePricing', () => {
  it('cobra el mueble de referencia por una sola cara', () => {
    const ms = materials('24000');
    const normalized = normalizeFurnitureModule(mod(), catalogOf(ms));
    const { total, lines } = computeFurniturePricing([normalized], ms, []);
    // Sin material de 3 mm en el catálogo, la trasera usa el material por defecto.
    expect(total.toFixed(2)).toBe('53172.58');
    expect(lines.every((l) => l.furnitureId === 'f1')).toBe(true);
    const area = lines.reduce((s, l) => s + l.areaM2, 0);
    expect(area).toBeCloseTo(2.215524, 6);
  });

  it('suma varios muebles y respeta los overrides de material', () => {
    const ms = materials('24000', '10000');
    const a = normalizeFurnitureModule(mod(), catalogOf(ms));
    const b = normalizeFurnitureModule(
      mod({
        materialConfig: {
          defaultMaterialId: MAT_A,
          overrides: { panels: { 'panel-left': MAT_B }, shelves: {}, compartments: {} },
        },
      }, 'f2'),
      catalogOf(ms),
    );
    const { total, lines } = computeFurniturePricing([a, b], ms, []);
    const left = lines.find((l) => l.furnitureId === 'f2' && l.panelId === 'panel-left')!;
    expect(left.materialId).toBe(MAT_B);
    expect(left.materialName).toBe('MDF');
    expect(left.unitPrice).toBe('10000.00');
    const alone = computeFurniturePricing([a], ms, []).total;
    expect(total.lt(alone.mul(2))).toBe(true);
  });

  it('da cero sin muebles', () => {
    const { total, lines } = computeFurniturePricing([], materials('24000'), []);
    expect(total.toFixed(2)).toBe('0.00');
    expect(lines).toEqual([]);
  });

  it('coincide al centavo con el total que calcula el frontend', () => {
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const ms = [
      ...materials('24000.37', '18543.91'),
      { id: MAT_HDF, name: 'Fibrofácil', thickness: 0.003, price: new Prisma.Decimal('7312.49') },
    ];
    const types = ['none', 'nailed', 'grooved'] as const;
    const catalog = catalogOf(ms);
    let shelfLines = 0;
    let n = 0;
    for (let i = 0; i < 300; i++) {
      const set: FurnitureModule[] = [];
      const size = 1 + Math.floor(rnd() * 4);
      for (let j = 0; j < size; j++) {
        const count = 1 + Math.floor(rnd() * 4);
        const widths = Array.from({ length: count }, () => 0.2 + rnd() * 0.5);
        const height = 0.4 + rnd() * 1.8;
        const compartments = widths.map((w, k) => {
          const secCount = 1 + Math.floor(rnd() * 5);
          return {
            id: `c${k}`,
            width: w,
            sections: Array.from({ length: secCount }, (_, q) => ({
              id: `s${k}-${q}`,
              height: (height / secCount) * (0.5 + rnd()),
            })),
          };
        });
        const shelves: Record<string, string> = {};
        compartments.forEach((c, k) => {
          if (c.sections.length >= 2 && rnd() > 0.5) shelves[`shelf-b0-c${k}`] = MAT_B;
        });
        const mod1 = normalizeFurnitureModule(
          mod(
            {
              width: widths.reduce((s2, w) => s2 + w, 0),
              height,
              depth: 0.25 + rnd() * 0.5,
              thickness: 0.015 + rnd() * 0.01,
              construction: {
                back: {
                  type: types[Math.floor(rnd() * 3)],
                  thickness: rnd() > 0.5 ? 0.003 : 0.002 + rnd() * 0.018,
                  grooveDepth: 0.002 + rnd() * 0.013,
                  grooveOffset: rnd() * 0.05,
                },
                shelves: { frontSetback: rnd() * 0.1, widthClearance: rnd() * 0.005 },
              },
              compartments,
              materialConfig: {
                defaultMaterialId: rnd() > 0.5 ? MAT_A : MAT_B,
                overrides: {
                  panels: rnd() > 0.5 ? { 'panel-left': MAT_B } : {},
                  shelves,
                  compartments: {},
                },
              },
            },
            `f${i}-${j}`,
          ),
          catalog,
        );
        set.push(mod1);
      }
      const expected = roundMoney(
        set.reduce((s2, x) => s2 + calculateFurnitureCost(x, catalog).total, 0),
      );
      const result = computeFurniturePricing(set, ms, []);
      shelfLines += result.lines.filter((l) => l.label === 'Balda').length;
      n++;
      expect(result.total.toFixed(2)).toBe(expected.toFixed(2));
    }
    expect(n).toBe(300);
    expect(shelfLines).toBeGreaterThan(0);
  });
});
