import { EdgeBanding, Hardware, Prisma } from '@prisma/client';
import { calculateFurnitureCost, roundMoney } from '@core/cost';
import { normalizeFurnitureModule } from '@core/structure';
import type { FrontZone, FurnitureCatalog, FurnitureFronts, FurnitureModule } from '@core/types';
import {
  edgeBandingsToCatalog,
  hardwareToCatalog,
} from '../../furniture/domain/furniture-core.mapper';
import { BoardQuoteLine, computeFurniturePricing } from './furniture-pricing';

const MAT_A = '33333333-3333-4333-8333-333333333333';
const MAT_B = '44444444-4444-4444-8444-444444444444';
const MAT_HDF = '55555555-5555-4555-8555-555555555555';
const EDGE_2 = '66666666-6666-4666-8666-666666666666';
const EDGE_04 = '77777777-7777-4777-8777-777777777777';
const EDGE_1 = '88888888-8888-4888-8888-888888888888';

const HINGE_ID = '99999999-9999-4999-8999-999999999999';
const HINGE_2_ID = '99999999-9999-4999-8999-999999999998';
const HANDLE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SLIDE_FAMILY = 'telescopica-45';

/** Herrajes de prueba con precios con centavos: dos bisagras, una manija y la familia de correderas. */
function hardwareRows(): Hardware[] {
  const row = (
    id: string,
    name: string,
    kind: string,
    price: string,
    unit: string,
    slide?: { lengthM: number },
  ) =>
    ({
      id,
      code: null,
      name,
      kind,
      price: new Prisma.Decimal(price),
      unit,
      lengthM: slide?.lengthM ?? null,
      family: slide ? SLIDE_FAMILY : null,
      sideClearanceM: slide ? 0.0125 : null,
    }) as Hardware;
  return [
    row(HINGE_ID, 'Bisagra A', 'hinge', '812.37', 'unit'),
    row(HINGE_2_ID, 'Bisagra B', 'hinge', '1033.33', 'unit'),
    row(HANDLE_ID, 'Manija barral', 'handle', '1499.99', 'unit'),
    ...[0.3, 0.35, 0.4, 0.45, 0.5, 0.55].map((len, k) =>
      row(
        `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb0${k}`,
        `Corredera ${Math.round(len * 1000)}`,
        'slide',
        `${3000 + k * 111}.${(k * 17 + 5) % 100}`.replace(/\.(\d)$/, '.0$1'),
        'pair',
        { lengthM: len },
      ),
    ),
  ];
}

/** Tapacantos de prueba: dos con descuento de espesor y uno sin él. */
function edgeRows(p2 = '1250.50', p04 = '399.99', p1 = '810.07'): EdgeBanding[] {
  const row = (id: string, name: string, thickness: number, discount: boolean, price: string) =>
    ({ id, name, thickness, discount, pricePerMeter: new Prisma.Decimal(price) }) as EdgeBanding;
  return [
    row(EDGE_2, 'PVC 2 mm', 0.002, true, p2),
    row(EDGE_04, 'PVC 0,4 mm', 0.0004, false, p04),
    row(EDGE_1, 'PVC 1 mm', 0.001, true, p1),
  ];
}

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

function catalogOf(
  ms: ReturnType<typeof materials>,
  edges: readonly EdgeBanding[] = [],
  hardware: readonly Hardware[] = [],
): FurnitureCatalog {
  return {
    boards: ms.map((m) => ({
      id: m.id,
      name: m.name,
      thickness: m.thickness,
      pricePerM2: Number(m.price),
      boardLengthM: 2.75,
      boardWidthM: 1.83,
      hasGrain: false,
    })),
    edges: edgeBandingsToCatalog(edges),
    hardware: hardwareToCatalog(hardware),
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
    const area = lines.reduce((s, l) => s + (l.kind === 'board' ? l.areaM2 : 0), 0);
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
    const left = lines.find(
      (l): l is BoardQuoteLine =>
        l.kind === 'board' && l.furnitureId === 'f2' && l.panelId === 'panel-left',
    )!;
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
    const edges = edgeRows();
    const hardware = hardwareRows();
    const catalog = catalogOf(ms, edges, hardware);
    const zoneKinds: FrontZone['kind'][] = ['door', 'door', 'drawer', 'open'];
    const randomFronts = (
      compartments: { id: string }[],
      height: number,
    ): FurnitureFronts => {
      const fronts: FurnitureFronts = {};
      for (const c of compartments) {
        if (rnd() > 0.8) continue;
        const n = 1 + Math.floor(rnd() * 3);
        fronts[c.id] = Array.from({ length: n }, (_, z) => {
          const kind = zoneKinds[Math.floor(rnd() * zoneKinds.length)];
          const zone: FrontZone = { id: `z${z}`, height: (height / n) * (0.6 + rnd() * 0.8), kind };
          if (kind === 'door') zone.hinge = (['left', 'right', 'double'] as const)[Math.floor(rnd() * 3)];
          return zone;
        });
      }
      return fronts;
    };
    const edgeIds = [EDGE_2, EDGE_04, EDGE_1];
    const pick = () => edgeIds[Math.floor(rnd() * edgeIds.length)];
    const sideList = ['L1', 'L2', 'A1', 'A2'] as const;
    let shelfLines = 0;
    let edgeLines = 0;
    let hardwareLines = 0;
    let boxLines = 0;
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
                fronts: { gap: 0.003 },
                drawers: { heightReduction: 0.03 + rnd() * 0.07 },
              },
              compartments,
              fronts: randomFronts(compartments, height),
              hardwareConfig: {
                hingeId: [HINGE_ID, HINGE_2_ID, null][Math.floor(rnd() * 3)],
                slideFamily: rnd() > 0.15 ? SLIDE_FAMILY : null,
                handleId: rnd() > 0.2 ? HANDLE_ID : null,
              },
              edgeConfig: {
                defaultEdgeBandingId: rnd() > 0.2 ? pick() : null,
                overrides: Object.fromEntries(
                  ['panel-left', 'panel-top', 'panel-bottom', 'separator-1', 'shelf-b0-c0'].map((id) => [
                    id,
                    Object.fromEntries(
                      sideList
                        .filter(() => rnd() > 0.5)
                        .map((side) => [side, rnd() > 0.2 ? pick() : null]),
                    ),
                  ]),
                ),
              },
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
      const result = computeFurniturePricing(set, ms, edges, hardware);
      shelfLines += result.lines.filter((l) => 'label' in l && l.label === 'Balda').length;
      edgeLines += result.lines.filter((l) => l.kind === 'edge').length;
      hardwareLines += result.lines.filter((l) => l.kind === 'hardware').length;
      boxLines += result.lines.filter((l) => 'panelId' in l && l.panelId.startsWith('drawer-')).length;
      n++;
      expect(result.total.toFixed(2)).toBe(expected.toFixed(2));
    }
    expect(n).toBe(300);
    expect(shelfLines).toBeGreaterThan(0);
    expect(edgeLines).toBeGreaterThan(0);
    expect(hardwareLines).toBeGreaterThan(0);
    expect(boxLines).toBeGreaterThan(0);
  });
});

describe('computeFurniturePricing con tapacantos', () => {
  it('suma los metros por precio por metro del lateral de referencia', () => {
    const ms = materials('24000');
    const edges = edgeRows('1250.50');
    const normalized = normalizeFurnitureModule(
      mod({ edgeConfig: { defaultEdgeBandingId: EDGE_2, overrides: {} } }),
      catalogOf(ms, edges),
    );
    const { lines, total } = computeFurniturePricing([normalized], ms, edges);
    const i = lines.findIndex((l) => 'panelId' in l && l.panelId === 'panel-left');
    const canto = lines[i + 1];
    expect(lines[i]).toMatchObject({ kind: 'board', areaM2: 0.396 });
    expect(canto).toMatchObject({
      kind: 'edge',
      panelId: 'panel-left',
      materialId: EDGE_2,
      materialName: 'PVC 2 mm',
      meters: 0.83,
      unitPrice: '1250.50',
      cost: '1037.92',
    });
    const exacto = lines.reduce((s, l) => s + Number(l.cost), 0);
    expect(Math.abs(Number(total) - exacto)).toBeLessThan(0.05);
  });

  it('sin tapacantos el resultado es el de antes', () => {
    const ms = materials('24000');
    const normalized = normalizeFurnitureModule(mod(), catalogOf(ms));
    const { lines } = computeFurniturePricing([normalized], ms, edgeRows());
    expect(lines.every((l) => l.kind === 'board')).toBe(true);
  });
});
