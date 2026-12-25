import {
  addFrontZone,
  equalizeFrontZones,
  frontPanelIds,
  frontZoneFloorRange,
  furnitureWarnings,
  hingeCount,
  MIN_FRONT_ZONE_HEIGHT_M,
  normalizeFronts,
  removeFrontZone,
  setFrontZoneHeight,
  setFrontZoneHinge,
  setFrontZoneKind,
  shelvesInsideFrontZone,
} from './fronts';
import { buildCutList } from './cutList';
import { calculateFurnitureCost } from './cost';
import { normalizeFurnitureModule } from './structure';
import { CONSTRUCTION_LIMITS, DEFAULT_CONSTRUCTION } from './types';
import type {
  BoardMaterialRef,
  FrontZone,
  FurnitureCatalog,
  FurnitureFronts,
  FurnitureModule,
} from './types';
import { resolveConstruction } from './construction';

const BOARDS: BoardMaterialRef[] = [
  { id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 10_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
  { id: 'mat-b', name: 'Roble', thickness: 0.018, pricePerM2: 20_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
];
const CATALOG: FurnitureCatalog = { boards: BOARDS, edges: [], hardware: [] };

const sum = (xs: number[]): number => xs.reduce((a, x) => a + x, 0);

/** Mueble de referencia: bajo 0,60 × 0,80 × 0,50 con 2 vanos de 0,30. */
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
      overrides: { panels: {}, shelves: {}, compartments: {}, fronts: {} },
    },
    ...over,
  };
}

const puerta = (id: string, height: number, hinge: FrontZone['hinge'] = 'left'): FrontZone => ({
  id,
  height,
  kind: 'door',
  hinge,
});

describe('hingeCount', () => {
  it('cuenta 2, 3, 4 y 5 bisagras en los límites de alto', () => {
    expect(hingeCount(0.1)).toBe(2);
    expect(hingeCount(0.9)).toBe(2);
    expect(hingeCount(0.901)).toBe(3);
    expect(hingeCount(1.6)).toBe(3);
    expect(hingeCount(1.601)).toBe(4);
    expect(hingeCount(2.2)).toBe(4);
    expect(hingeCount(2.201)).toBe(5);
  });
});

describe('normalizeFronts', () => {
  it('descarta vanos inexistentes y datos que no son zonas', () => {
    const mod = referencia();
    const out = normalizeFronts(mod, {
      c1: [puerta('z1', 0.8)],
      fantasma: [puerta('z2', 0.8)],
      c2: 'no es una lista',
    });
    expect(Object.keys(out)).toEqual(['c1']);
    expect(normalizeFronts(mod, null)).toEqual({});
    expect(normalizeFronts(mod, [1, 2])).toEqual({});
  });

  it('quita el vano sin zonas y completa ids y tipo inválido como abierto', () => {
    const mod = referencia();
    const out = normalizeFronts(mod, {
      c1: [],
      c2: [{ height: 0.4, kind: 'raro' }, { id: 'zz', height: 0.4, kind: 'drawer' }],
    });
    expect(out.c1).toBeUndefined();
    expect(out.c2[0].kind).toBe('open');
    expect(out.c2[0].id).toEqual(expect.any(String));
    expect(out.c2[0].id).not.toBe('');
    expect(out.c2[1].id).toBe('zz');
  });

  it('pone bisagra izquierda por defecto en puertas y la quita en lo demás', () => {
    const mod = referencia();
    const out = normalizeFronts(mod, {
      c1: [
        { id: 'a', height: 0.4, kind: 'door' },
        { id: 'b', height: 0.4, kind: 'drawer', hinge: 'right' },
      ],
      c2: [{ id: 'c', height: 0.8, kind: 'door', hinge: 'invalida' }],
    });
    expect(out.c1[0].hinge).toBe('left');
    expect('hinge' in out.c1[1]).toBe(false);
    expect(out.c2[0].hinge).toBe('left');
    expect(normalizeFronts(mod, { c1: [puerta('a', 0.8, 'double')] }).c1[0].hinge).toBe('double');
  });

  it('reescala las alturas en proporción hasta sumar el alto del mueble', () => {
    const mod = referencia();
    const out = normalizeFronts(mod, {
      c1: [puerta('a', 1), puerta('b', 3)],
    });
    expect(out.c1[0].height).toBeCloseTo(0.2, 9);
    expect(out.c1[1].height).toBeCloseTo(0.6, 9);
    expect(sum(out.c1.map((z) => z.height))).toBeCloseTo(0.8, 12);
  });

  it('respeta el mínimo de 0,06 m por zona', () => {
    const mod = referencia();
    const out = normalizeFronts(mod, {
      c1: [puerta('a', 0.001), puerta('b', 5)],
    });
    expect(out.c1[0].height).toBeGreaterThanOrEqual(MIN_FRONT_ZONE_HEIGHT_M - 1e-9);
    expect(sum(out.c1.map((z) => z.height))).toBeCloseTo(0.8, 12);
  });

  it('con demasiadas zonas para el alto descarta las de arriba', () => {
    const mod = referencia({ height: 0.2 });
    const zonas = Array.from({ length: 5 }, (_, i) => puerta(`z${i}`, 0.04));
    const out = normalizeFronts(mod, { c1: zonas });
    expect(out.c1.map((z) => z.id)).toEqual(['z0', 'z1', 'z2']);
    expect(out.c1.every((z) => z.height >= MIN_FRONT_ZONE_HEIGHT_M - 1e-9)).toBe(true);
    expect(sum(out.c1.map((z) => z.height))).toBeCloseTo(0.2, 12);
  });

  it('es idempotente y no cambia lo que ya está bien', () => {
    const mod = referencia({ height: 0.797 });
    const once = normalizeFronts(mod, {
      c1: [puerta('a', 0.3), puerta('b', 0.2), puerta('c', 0.1)],
    });
    expect(normalizeFronts(mod, once)).toEqual(once);
    expect(sum(once.c1.map((z) => z.height))).toBeCloseTo(0.797, 12);
  });
});

describe('normalizeFurnitureModule con frentes', () => {
  it('datos viejos sin fronts quedan con {} y el mismo despiece y costo', () => {
    const viejo = referencia();
    const nuevo = normalizeFurnitureModule(viejo, CATALOG);
    expect(nuevo.fronts).toEqual({});
    expect(nuevo.materialConfig?.overrides.fronts).toEqual({});
    expect(nuevo.construction?.fronts).toEqual({ gap: 0.003 });
    const antes = buildCutList(viejo, CATALOG);
    const despues = buildCutList(nuevo, CATALOG);
    expect(despues).toEqual(antes);
    expect(calculateFurnitureCost(nuevo, CATALOG).total).toBe(
      calculateFurnitureCost(viejo, CATALOG).total,
    );
  });

  it('descarta zonas de vanos que ya no existen', () => {
    const out = normalizeFurnitureModule(
      referencia({ fronts: { c1: [puerta('a', 0.8)], c9: [puerta('b', 0.8)] } }),
      CATALOG,
    );
    expect(Object.keys(out.fronts ?? {})).toEqual(['c1']);
  });

  it('al cambiar el alto del mueble reescala las zonas', () => {
    const base = normalizeFurnitureModule(
      referencia({ fronts: { c1: [puerta('a', 0.2), puerta('b', 0.6)] } }),
      CATALOG,
    );
    expect(base.fronts?.c1.map((z) => z.height)).toEqual([0.2, 0.6]);
    const alto = normalizeFurnitureModule({ ...base, height: 1.6 }, CATALOG);
    const hs = alto.fronts?.c1.map((z) => z.height) ?? [];
    expect(hs[0]).toBeCloseTo(0.4, 9);
    expect(hs[1]).toBeCloseTo(1.2, 9);
    expect(sum(hs)).toBeCloseTo(1.6, 12);
  });

  it('descarta frontsMaterialId y overrides.fronts con materiales o piezas inexistentes', () => {
    const out = normalizeFurnitureModule(
      referencia({
        fronts: { c1: [puerta('a', 0.8)] },
        materialConfig: {
          defaultMaterialId: 'mat-a',
          frontsMaterialId: 'fantasma',
          overrides: {
            panels: {},
            shelves: {},
            compartments: {},
            fronts: { 'front-c1-z0': 'mat-b', 'front-c1-z9': 'mat-b', 'front-c2-z0': 'mat-b' },
          },
        },
      }),
      CATALOG,
    );
    expect(out.materialConfig?.frontsMaterialId).toBeUndefined();
    expect(out.materialConfig?.overrides.fronts).toEqual({ 'front-c1-z0': 'mat-b' });
    const ok = normalizeFurnitureModule(
      referencia({
        materialConfig: { defaultMaterialId: 'mat-a', frontsMaterialId: 'mat-b', overrides: { panels: {}, shelves: {}, compartments: {} } },
      }),
      CATALOG,
    );
    expect(ok.materialConfig?.frontsMaterialId).toBe('mat-b');
  });

  it('con el catálogo vacío conserva los ids de materiales de frentes', () => {
    const out = normalizeFurnitureModule(
      referencia({
        fronts: { c1: [puerta('a', 0.8)] },
        materialConfig: {
          defaultMaterialId: 'x',
          frontsMaterialId: 'y',
          overrides: { panels: {}, shelves: {}, compartments: {}, fronts: { 'front-c1-z0': 'z' } },
        },
      }),
      { boards: [], edges: [], hardware: [] },
    );
    expect(out.materialConfig?.frontsMaterialId).toBe('y');
    expect(out.materialConfig?.overrides.fronts).toEqual({ 'front-c1-z0': 'z' });
  });

  it('es idempotente con frentes pseudoaleatorios', () => {
    let seed = 777;
    const rand = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
    const kinds = ['open', 'door', 'drawer', 'raro'];
    const hinges = ['left', 'right', 'double', undefined, 'mala'];
    for (let i = 0; i < 300; i++) {
      const height = 0.3 + rand() * 2.1;
      const fronts: Record<string, unknown> = {};
      for (const cid of ['c1', 'c2', 'c9']) {
        const n = Math.floor(rand() * 6);
        fronts[cid] = Array.from({ length: n }, (_, j) => ({
          id: rand() < 0.2 ? undefined : `${cid}z${j}`,
          height: rand() * 1.2 - 0.1,
          kind: kinds[Math.floor(rand() * kinds.length)],
          hinge: hinges[Math.floor(rand() * hinges.length)],
        }));
      }
      const mod = referencia({ height, fronts: fronts as FurnitureFronts });
      const once = normalizeFurnitureModule(mod, CATALOG);
      for (const zones of Object.values(once.fronts ?? {})) {
        expect(Math.abs(sum(zones.map((z) => z.height)) - once.height)).toBeLessThan(1e-9);
        expect(zones.every((z) => z.height >= MIN_FRONT_ZONE_HEIGHT_M - 1e-9)).toBe(true);
      }
      expect({ i, twice: normalizeFurnitureModule(once, CATALOG) }).toEqual({ i, twice: once });
    }
  });
});

describe('resolveConstruction.fronts', () => {
  it('usa 3 mm si falta y acota a los límites', () => {
    expect(resolveConstruction({ hasBackPanel: true }).fronts).toEqual({ gap: 0.003 });
    const con = (gap: unknown) =>
      resolveConstruction({
        hasBackPanel: true,
        construction: { ...DEFAULT_CONSTRUCTION, fronts: { gap } as { gap: number } },
      }).fronts.gap;
    expect(con(0)).toBe(CONSTRUCTION_LIMITS.frontGap.min);
    expect(con(1)).toBe(CONSTRUCTION_LIMITS.frontGap.max);
    expect(con('x')).toBe(0.003);
    expect(con(0.004)).toBe(0.004);
  });
});

describe('mutaciones de zonas', () => {
  const mod = (fronts: FurnitureFronts = {}): FurnitureModule => referencia({ fronts });
  const alturas = (f: FurnitureFronts, cid: string): number[] => f[cid].map((z) => z.height);

  it('addFrontZone: vano sin zonas recibe una puerta a todo el alto', () => {
    const f = addFrontZone(mod(), 'c1');
    expect(f.c1).toHaveLength(1);
    expect(f.c1[0]).toMatchObject({ kind: 'door', hinge: 'left', height: 0.8 });
  });

  it('addFrontZone: parte la zona más alta en dos mitades del mismo tipo, la nueva arriba', () => {
    const m = mod({ c1: [puerta('a', 0.2, 'right'), { id: 'b', height: 0.6, kind: 'drawer' }] });
    const f = addFrontZone(m, 'c1');
    expect(f.c1.map((z) => z.kind)).toEqual(['door', 'drawer', 'drawer']);
    expect(alturas(f, 'c1')).toEqual([0.2, 0.3, 0.3]);
    expect(f.c1[1].id).toBe('b');
    expect(f.c1[2].id).not.toBe('b');
    expect(m.fronts?.c1).toHaveLength(2);
  });

  it('addFrontZone: no parte una zona que quedaría bajo el mínimo y ignora vanos inexistentes', () => {
    const m = mod({ c1: [puerta('a', 0.1), puerta('b', 0.7)] });
    const chico = referencia({ height: 0.1, fronts: { c1: [puerta('a', 0.1)] } });
    expect(addFrontZone(chico, 'c1').c1).toHaveLength(1);
    expect(addFrontZone(m, 'nada')).toEqual(m.fronts);
  });

  it('removeFrontZone: el alto pasa a la vecina de abajo, o a la de arriba si era la primera', () => {
    const m = mod({ c1: [puerta('a', 0.2), puerta('b', 0.3), puerta('c', 0.3)] });
    expect(alturas(removeFrontZone(m, 'c1', 1), 'c1')).toEqual([0.5, 0.3]);
    expect(alturas(removeFrontZone(m, 'c1', 0), 'c1')).toEqual([0.5, 0.3]);
    expect(alturas(removeFrontZone(m, 'c1', 2), 'c1')).toEqual([0.2, 0.6]);
  });

  it('removeFrontZone: quitar la última zona deja el vano abierto', () => {
    const m = mod({ c1: [puerta('a', 0.8)], c2: [puerta('b', 0.8)] });
    const f = removeFrontZone(m, 'c1', 0);
    expect(f.c1).toBeUndefined();
    expect(f.c2).toHaveLength(1);
  });

  it('setFrontZoneHeight: toma la diferencia de la zona de arriba, o de abajo en la última', () => {
    const m = mod({ c1: [puerta('a', 0.2), puerta('b', 0.3), puerta('c', 0.3)] });
    expect(alturas(setFrontZoneHeight(m, 'c1', 0, 0.3), 'c1')).toEqual([0.3, 0.2, 0.3]);
    const ult = alturas(setFrontZoneHeight(m, 'c1', 2, 0.4), 'c1');
    expect(ult[0]).toBe(0.2);
    expect(ult[1]).toBeCloseTo(0.2, 9);
    expect(ult[2]).toBe(0.4);
  });

  it('setFrontZoneHeight: nunca baja de 0,06 m ni deja a la vecina bajo el mínimo', () => {
    const m = mod({ c1: [puerta('a', 0.2), puerta('b', 0.3), puerta('c', 0.3)] });
    expect(alturas(setFrontZoneHeight(m, 'c1', 0, 0.01), 'c1')[0]).toBe(0.06);
    const alto = alturas(setFrontZoneHeight(m, 'c1', 0, 5), 'c1');
    expect(alto[1]).toBeCloseTo(0.06, 9);
    expect(sum(alto)).toBeCloseTo(0.8, 12);
    const unica = mod({ c1: [puerta('a', 0.8)] });
    expect(alturas(setFrontZoneHeight(unica, 'c1', 0, 0.3), 'c1')).toEqual([0.8]);
  });

  it('setFrontZoneKind y setFrontZoneHinge mantienen la bisagra solo en puertas', () => {
    const m = mod({ c1: [puerta('a', 0.4, 'right'), puerta('b', 0.4)] });
    const cajon = setFrontZoneKind(m, 'c1', 0, 'drawer');
    expect(cajon.c1[0].kind).toBe('drawer');
    expect('hinge' in cajon.c1[0]).toBe(false);
    const vuelta = setFrontZoneKind({ ...m, fronts: cajon }, 'c1', 0, 'door');
    expect(vuelta.c1[0].hinge).toBe('left');
    expect(setFrontZoneHinge(m, 'c1', 1, 'double').c1[1].hinge).toBe('double');
    expect('hinge' in setFrontZoneHinge({ ...m, fronts: cajon }, 'c1', 0, 'right').c1[0]).toBe(
      false,
    );
  });

  it('equalizeFrontZones reparte el alto por igual con el resto en la última', () => {
    const m = mod({ c1: [puerta('a', 0.1), puerta('b', 0.2), puerta('c', 0.5)] });
    const f = equalizeFrontZones(m, 'c1');
    const hs = alturas(f, 'c1');
    expect(hs[0]).toBe(0.2667);
    expect(hs[1]).toBe(0.2667);
    expect(hs[2]).toBeCloseTo(0.2666, 9);
    expect(sum(hs)).toBeCloseTo(0.8, 12);
  });

  it('las mutaciones no modifican el mueble recibido', () => {
    const m = mod({ c1: [puerta('a', 0.4), puerta('b', 0.4)] });
    const copia = JSON.parse(JSON.stringify(m.fronts));
    addFrontZone(m, 'c1');
    removeFrontZone(m, 'c1', 0);
    setFrontZoneHeight(m, 'c1', 0, 0.2);
    setFrontZoneKind(m, 'c1', 0, 'drawer');
    equalizeFrontZones(m, 'c1');
    expect(m.fronts).toEqual(copia);
  });
});

describe('rangos, baldas e ids', () => {
  const conBalda = (): FurnitureModule =>
    referencia({
      compartments: [
        {
          id: 'c1',
          width: 0.3,
          sections: [
            { id: 's1', height: 0.3 },
            { id: 's2', height: 0.5 },
          ],
        },
        { id: 'c2', width: 0.3, sections: [{ id: 's3', height: 0.8 }] },
      ],
      fronts: {
        c1: [{ id: 'a', height: 0.4, kind: 'drawer' }, puerta('b', 0.4)],
      },
    });

  it('frontZoneFloorRange mide desde el suelo', () => {
    const m = conBalda();
    expect(frontZoneFloorRange(m, 'c1', 0)).toEqual({ y0: 0, y1: 0.4 });
    const r = frontZoneFloorRange(m, 'c1', 1);
    expect(r.y0).toBeCloseTo(0.4, 12);
    expect(r.y1).toBeCloseTo(0.8, 12);
  });

  it('shelvesInsideFrontZone lista las baldas estrictamente dentro de la zona', () => {
    const m = conBalda();
    expect(shelvesInsideFrontZone(m, 'c1', 0)).toEqual([0]);
    expect(shelvesInsideFrontZone(m, 'c1', 1)).toEqual([]);
    const justo = { ...m, fronts: { c1: [puerta('a', 0.3), puerta('b', 0.5)] } };
    expect(shelvesInsideFrontZone(justo, 'c1', 0)).toEqual([]);
  });

  it('frontPanelIds: abiertas no generan pieza y la puerta doble genera dos hojas', () => {
    const m = referencia({
      fronts: {
        c1: [
          { id: 'a', height: 0.2, kind: 'open' },
          puerta('b', 0.3, 'double'),
          { id: 'c', height: 0.3, kind: 'drawer' },
        ],
        c2: [puerta('d', 0.8)],
      },
    });
    expect(frontPanelIds(m)).toEqual([
      'front-c1-z1-l',
      'front-c1-z1-r',
      'front-c1-z2',
      'front-c2-z0',
    ]);
  });
});

describe('furnitureWarnings', () => {
  it('avisa de una puerta simple de más de 0,60 m y no de una de 0,60 m', () => {
    const ancho = referencia({
      width: 0.62,
      compartments: [{ id: 'c1', width: 0.62, sections: [{ id: 's', height: 0.8 }] }],
      fronts: { c1: [puerta('a', 0.8)] },
    });
    const w = furnitureWarnings(ancho);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ code: 'wide-door', panelId: 'front-c1-z0', compartmentId: 'c1' });
    expect(w[0].message).toBe(
      'La puerta del vano 1 mide 617 mm de ancho: conviene una puerta doble.',
    );
    const justo = referencia({
      width: 0.6,
      compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's', height: 0.8 }] }],
      fronts: { c1: [puerta('a', 0.8)] },
    });
    expect(furnitureWarnings(justo)).toEqual([]);
  });

  it('avisa de una puerta de menos de 100 mm de alto, simple o doble, y no de una de 100 mm', () => {
    const conZona = (alto: number, hinge: FrontZone['hinge']) =>
      referencia({
        fronts: { c1: [puerta('a', alto, hinge), { id: 'b', height: 0.8 - alto, kind: 'open' }] },
      });
    for (const hinge of ['left', 'double'] as const) {
      expect(furnitureWarnings(conZona(0.102, hinge))).toEqual([
        {
          code: 'short-door',
          message: 'La puerta mide menos de 100 mm de alto: no lleva bisagras.',
          panelId: hinge === 'double' ? 'front-c1-z0-l' : 'front-c1-z0',
          compartmentId: 'c1',
        },
      ]);
      expect(furnitureWarnings(conZona(0.103, hinge))).toEqual([]);
    }
  });

  it('no avisa de puertas dobles y numera los vanos desde 1', () => {
    const doble = referencia({
      width: 1.2,
      compartments: [
        { id: 'c1', width: 0.4, sections: [{ id: 's', height: 0.8 }] },
        { id: 'c2', width: 0.8, sections: [{ id: 't', height: 0.8 }] },
      ],
      fronts: { c1: [puerta('a', 0.8)], c2: [puerta('b', 0.8, 'double')] },
    });
    expect(furnitureWarnings(doble)).toEqual([]);
    const dos = { ...doble, fronts: { c2: [puerta('b', 0.8)] } };
    expect(furnitureWarnings(dos)[0].message).toContain('vano 2');
  });

  it('avisa de baldas dentro de una zona de cajones, una vez por vano', () => {
    const m = referencia({
      compartments: [
        {
          id: 'c1',
          width: 0.3,
          sections: [
            { id: 's1', height: 0.2 },
            { id: 's2', height: 0.2 },
            { id: 's3', height: 0.4 },
          ],
        },
        { id: 'c2', width: 0.3, sections: [{ id: 's4', height: 0.8 }] },
      ],
      fronts: { c1: [{ id: 'a', height: 0.8, kind: 'drawer' }] },
    });
    const w = furnitureWarnings(m);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ code: 'shelves-in-drawer', compartmentId: 'c1' });
    expect(w[0].message).toBe('El vano 1 tiene baldas dentro de la zona de cajones.');
  });
});
