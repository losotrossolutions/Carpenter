import { calculateFurnitureCost } from './cost';
import { buildCutList, edgeBandingMeters } from './cutList';
import { buildFurniturePanels } from './geometry';
import { shortLabelNotes } from './labels';
import { resolveBoardMaterialId } from './materials';
import { normalizeFurnitureModule } from './structure';
import type {
  BoardMaterialRef,
  FrontZone,
  FurnitureCatalog,
  FurnitureFronts,
  FurnitureModule,
} from './types';

const BOARDS: BoardMaterialRef[] = [
  { id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 10_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
  { id: 'mat-b', name: 'Roble', thickness: 0.018, pricePerM2: 20_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
  { id: 'mat-g', name: 'Frente grueso', thickness: 0.019, pricePerM2: 30_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
];
const CATALOG: FurnitureCatalog = { boards: BOARDS, edges: [], hardware: [] };
const PVC2 = 'pvc-2';
const CON_CANTOS: FurnitureCatalog = {
  boards: BOARDS,
  hardware: [],
  edges: [{ id: PVC2, name: 'PVC 2 mm', thickness: 0.002, discount: true, pricePerMeter: 1_000 }],
};

const puerta = (id: string, height: number, hinge: FrontZone['hinge'] = 'left'): FrontZone => ({
  id,
  height,
  kind: 'door',
  hinge,
});
const cajon = (id: string, height: number): FrontZone => ({ id, height, kind: 'drawer' });

/** Mueble de referencia: bajo 0,60 × 0,80 × 0,50, 18 mm, 2 vanos de 0,30; ya normalizado. */
function referencia(
  over: Partial<FurnitureModule> = {},
  catalog: FurnitureCatalog = CATALOG,
): FurnitureModule {
  return normalizeFurnitureModule(
    {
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
      // Con el catálogo de herrajes vacío se conserva: las puertas llevan la nota de bisagra.
      hardwareConfig: { hingeId: 'bisagra', slideFamily: null, handleId: null },
      materialConfig: {
        defaultMaterialId: 'mat-a',
        overrides: { panels: {}, shelves: {}, compartments: {}, fronts: {} },
      },
      ...over,
    },
    catalog,
  );
}

const conFrentes = (fronts: FurnitureFronts, over: Partial<FurnitureModule> = {}) =>
  referencia({ fronts, ...over });

const pieza = (mod: FurnitureModule, id: string, catalog: FurnitureCatalog = CATALOG) => {
  const p = buildCutList(mod, catalog).find((x) => x.panelId === id);
  if (!p) throw new Error(`falta la pieza ${id}`);
  return p;
};

describe('frentes en el despiece', () => {
  it('mueble bajo de referencia con una puerta por vano: dos puertas de 0,297 × 0,797 con 2 bisagras', () => {
    const mod = conFrentes({ c1: [puerta('a', 0.8, 'left')], c2: [puerta('b', 0.8, 'right')] });
    const p1 = pieza(mod, 'front-c1-z0');
    const p2 = pieza(mod, 'front-c2-z0');
    for (const p of [p1, p2]) {
      expect(p.role).toBe('door');
      expect(p.label).toBe('Puerta');
      expect(p.finishedLengthM).toBe(0.297);
      expect(p.finishedWidthM).toBe(0.797);
      expect(p.thicknessM).toBe(0.018);
    }
    expect(p1.notes).toEqual(['Perforación bisagra Ø35 mm a 22 mm del canto (×2), lado izquierdo']);
    expect(p2.notes).toEqual(['Perforación bisagra Ø35 mm a 22 mm del canto (×2), lado derecho']);
  });

  it('la nota usa el Ø y la distancia al canto de la bisagra del mueble, y se abrevia igual', () => {
    const catalog: FurnitureCatalog = {
      ...CATALOG,
      hardware: [
        {
          id: 'bisagra',
          name: 'Bisagra 26 mm',
          kind: 'hinge',
          price: 900,
          unit: 'unit',
          lengthM: null,
          family: null,
          sideClearanceM: null,
          drilling: { cupDiameterM: 0.026, cupEdgeDistanceM: 0.0225 },
        },
      ],
    };
    const mod = referencia({ fronts: { c1: [puerta('a', 0.8)] } }, catalog);
    const notes = pieza(mod, 'front-c1-z0', catalog).notes ?? [];
    expect(notes).toEqual(['Perforación bisagra Ø26 mm a 22,5 mm del canto (×2), lado izquierdo']);
    expect(shortLabelNotes(notes)).toEqual(['Bisagras ×2 izq.']);
  });

  it('una puerta de menos de 100 mm de alto no lleva nota de perforación', () => {
    const conAlto = (alto: number) =>
      conFrentes({
        c1: [puerta('a', alto), { id: 'b', height: 0.8 - alto, kind: 'open' }],
      });
    const baja = pieza(conAlto(0.102), 'front-c1-z0');
    expect(baja.finishedWidthM).toBe(0.099);
    expect(baja.notes).toBeUndefined();
    expect(pieza(conAlto(0.103), 'front-c1-z0').notes?.[0]).toContain('(×2)');
  });

  it('un solo vano con puerta doble: dos hojas de 0,297 × 0,797', () => {
    const mod = conFrentes(
      { c1: [puerta('a', 0.8, 'double')] },
      { compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.8 }] }] },
    );
    const l = pieza(mod, 'front-c1-z0-l');
    const r = pieza(mod, 'front-c1-z0-r');
    expect(l.label).toBe('Puerta hoja I');
    expect(r.label).toBe('Puerta hoja D');
    for (const h of [l, r]) {
      expect(h.finishedLengthM).toBe(0.297);
      expect(h.finishedWidthM).toBe(0.797);
    }
    expect(l.notes).toEqual(['Perforación bisagra Ø35 mm a 22 mm del canto (×2), lado izquierdo']);
    expect(r.notes).toEqual(['Perforación bisagra Ø35 mm a 22 mm del canto (×2), lado derecho']);
    expect(buildCutList(mod, CATALOG).some((p) => p.panelId === 'front-c1-z0')).toBe(false);
  });

  it('columna de 2,00 m con puerta a todo el alto: alto 1,997 y 4 bisagras', () => {
    const mod = conFrentes(
      { c1: [puerta('a', 2)] },
      {
        type: 'tall_cabinet',
        height: 2,
        depth: 0.6,
        compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 2 }] }],
      },
    );
    const p = pieza(mod, 'front-c1-z0');
    expect(p.finishedWidthM).toBe(1.997);
    expect(p.notes).toEqual(['Perforación bisagra Ø35 mm a 22 mm del canto (×4), lado izquierdo']);
  });

  it('cajonera de 0,50 × 0,72 con 1 vano y 3 cajones iguales: frentes de 0,497 × 0,237', () => {
    const mod = referencia({
      type: 'drawer_unit',
      width: 0.5,
      height: 0.72,
      depth: 0.56,
      compartments: [{ id: 'c1', width: 0.5, sections: [{ id: 's1', height: 0.72 }] }],
      fronts: { c1: [cajon('a', 0.24), cajon('b', 0.24), cajon('c', 0.24)] },
    });
    for (const n of [0, 1, 2]) {
      const p = pieza(mod, `front-c1-z${n}`);
      expect(p.role).toBe('drawerFront');
      expect(p.label).toBe('Frente de cajón');
      expect(p.finishedLengthM).toBe(0.497);
      expect(p.finishedWidthM).toBe(0.237);
      expect(p.notes).toBeUndefined();
    }
  });

  it('los frentes llevan tapacanto en los cuatro lados por defecto y se descuenta el espesor', () => {
    const mod = referencia(
      {
        fronts: { c1: [puerta('a', 0.8)], c2: [cajon('b', 0.8)] },
        edgeConfig: { defaultEdgeBandingId: PVC2, overrides: {} },
      },
      CON_CANTOS,
    );
    const d = pieza(mod, 'front-c1-z0', CON_CANTOS);
    expect(d.edges).toEqual({ L1: PVC2, L2: PVC2, A1: PVC2, A2: PVC2 });
    // Largo (X) pierde A1 y A2; ancho (Y) pierde L1 y L2.
    expect(d.finishedLengthM).toBe(0.297);
    expect(d.lengthM).toBe(0.293);
    expect(d.widthM).toBe(0.793);
    expect(edgeBandingMeters(d)).toBeCloseTo(2 * 0.297 + 2 * 0.797 + 4 * 0.03, 9);
    expect(pieza(mod, 'front-c2-z0', CON_CANTOS).edges).toEqual(d.edges);
  });

  it('sin tapacanto por defecto los frentes quedan sin canto', () => {
    const mod = conFrentes({ c1: [puerta('a', 0.8)] });
    expect(pieza(mod, 'front-c1-z0').edges).toEqual({ L1: null, L2: null, A1: null, A2: null });
  });

  it('un canto propio de un frente se respeta', () => {
    const mod = referencia(
      {
        fronts: { c1: [puerta('a', 0.8)] },
        edgeConfig: { defaultEdgeBandingId: PVC2, overrides: { 'front-c1-z0': { L2: null } } },
      },
      CON_CANTOS,
    );
    expect(pieza(mod, 'front-c1-z0', CON_CANTOS).edges).toEqual({
      L1: PVC2,
      L2: null,
      A1: PVC2,
      A2: PVC2,
    });
  });

  it('al cambiar el alto del mueble se reescalan las zonas y las medidas de los frentes', () => {
    const base = conFrentes({ c1: [cajon('a', 0.2), puerta('b', 0.6)] });
    expect(pieza(base, 'front-c1-z0').finishedWidthM).toBe(0.197);
    expect(pieza(base, 'front-c1-z1').finishedWidthM).toBe(0.597);
    const alto = normalizeFurnitureModule({ ...base, height: 1.6 }, CATALOG);
    expect(pieza(alto, 'front-c1-z0').finishedWidthM).toBe(0.397);
    expect(pieza(alto, 'front-c1-z1').finishedWidthM).toBe(1.197);
    expect(pieza(alto, 'front-c1-z1').notes?.[0]).toContain('(×3)');
  });

  it('el material y el espesor del frente salen del material de frentes', () => {
    const mod = referencia({
      fronts: { c1: [puerta('a', 0.8)], c2: [puerta('b', 0.8)] },
      materialConfig: {
        defaultMaterialId: 'mat-a',
        frontsMaterialId: 'mat-g',
        overrides: {
          panels: {},
          shelves: {},
          compartments: {},
          fronts: { 'front-c2-z0': 'mat-b' },
        },
      },
    });
    const p1 = pieza(mod, 'front-c1-z0');
    expect(p1.materialId).toBe('mat-g');
    expect(p1.thicknessM).toBe(0.019);
    const p2 = pieza(mod, 'front-c2-z0');
    expect(p2.materialId).toBe('mat-b');
    expect(p2.thicknessM).toBe(0.018);
    // El cuerpo sigue con el material por defecto.
    expect(pieza(mod, 'panel-left').materialId).toBe('mat-a');
    expect(resolveBoardMaterialId(mod, { id: 'front-c1-z0', role: 'door' }, CATALOG)).toBe('mat-g');
  });

  it('sin material de frentes usa el del cuerpo', () => {
    const mod = conFrentes({ c1: [puerta('a', 0.8)] });
    expect(pieza(mod, 'front-c1-z0').materialId).toBe('mat-a');
  });
});

describe('frentes en la geometría', () => {
  it('puerta simple: centrada en su zona de la grilla y delante del cuerpo', () => {
    const mod = conFrentes({ c1: [puerta('a', 0.8)], c2: [puerta('b', 0.8, 'right')] });
    const panels = buildFurniturePanels(mod, CATALOG);
    const p1 = panels.find((p) => p.id === 'front-c1-z0');
    const p2 = panels.find((p) => p.id === 'front-c2-z0');
    expect(p1?.position[0]).toBeCloseTo(-0.15, 12);
    expect(p2?.position[0]).toBeCloseTo(0.15, 12);
    expect(p1?.position[1]).toBeCloseTo(0.4, 12);
    expect(p1?.position[2]).toBeCloseTo(0.25 + 0.009, 12);
    expect(p1?.size[0]).toBeCloseTo(0.297, 12);
    expect(p1?.size[1]).toBeCloseTo(0.797, 12);
    expect(p1?.size[2]).toBeCloseTo(0.018, 12);
  });

  it('la altura de cada zona se apila desde el suelo', () => {
    const mod = conFrentes({ c1: [cajon('a', 0.2), puerta('b', 0.6)] });
    const panels = buildFurniturePanels(mod, CATALOG);
    expect(panels.find((p) => p.id === 'front-c1-z0')?.position[1]).toBeCloseTo(0.1, 12);
    expect(panels.find((p) => p.id === 'front-c1-z1')?.position[1]).toBeCloseTo(0.5, 12);
  });

  it('puerta doble: las hojas quedan a cada lado con la luz entre ellas', () => {
    const mod = conFrentes(
      { c1: [puerta('a', 0.8, 'double')] },
      { compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.8 }] }] },
    );
    const panels = buildFurniturePanels(mod, CATALOG);
    const l = panels.find((p) => p.id === 'front-c1-z0-l');
    const r = panels.find((p) => p.id === 'front-c1-z0-r');
    expect(l?.role).toBe('door');
    expect(l?.position[0]).toBeCloseTo(-0.15, 12);
    expect(r?.position[0]).toBeCloseTo(0.15, 12);
    expect(l?.size[0]).toBeCloseTo(0.297, 12);
    // Luz total entre hojas = g (3 mm).
    const gap = (r?.position[0] ?? 0) - (l?.position[0] ?? 0) - (l?.size[0] ?? 0);
    expect(gap).toBeCloseTo(0.003, 12);
  });

  it('el espesor sale del material de frentes y la posición en z lo acompaña', () => {
    const mod = referencia({
      fronts: { c1: [puerta('a', 0.8)] },
      materialConfig: {
        defaultMaterialId: 'mat-a',
        frontsMaterialId: 'mat-g',
        overrides: { panels: {}, shelves: {}, compartments: {}, fronts: {} },
      },
    });
    const p = buildFurniturePanels(mod, CATALOG).find((x) => x.id === 'front-c1-z0');
    expect(p?.size[2]).toBeCloseTo(0.019, 12);
    expect(p?.position[2]).toBeCloseTo(0.25 + 0.0095, 12);
    // Sin catálogo, el del cuerpo.
    const sin = buildFurniturePanels(mod).find((x) => x.id === 'front-c1-z0');
    expect(sin?.size[2]).toBeCloseTo(0.018, 12);
  });

  it('la luz configurable cambia las medidas', () => {
    const base = conFrentes({ c1: [puerta('a', 0.8)] });
    const mod = {
      ...base,
      construction: { ...base.construction!, fronts: { gap: 0.005 } },
    };
    const p = pieza(mod, 'front-c1-z0');
    expect(p.finishedLengthM).toBe(0.295);
    expect(p.finishedWidthM).toBe(0.795);
  });

  it('las zonas abiertas no generan pieza', () => {
    const mod = conFrentes({ c1: [{ id: 'a', height: 0.4, kind: 'open' }, puerta('b', 0.4)] });
    const ids = buildFurniturePanels(mod, CATALOG)
      .filter((p) => p.id.startsWith('front-'))
      .map((p) => p.id);
    expect(ids).toEqual(['front-c1-z1']);
  });

  it('sin frentes no se agrega ninguna pieza', () => {
    const mod = referencia();
    expect(buildFurniturePanels(mod, CATALOG).some((p) => p.id.startsWith('front-'))).toBe(false);
  });
});

describe('costo con frentes', () => {
  it('el costo suma el área de los frentes por el precio de su material', () => {
    const sin = referencia();
    const con = conFrentes({ c1: [puerta('a', 0.8)], c2: [puerta('b', 0.8)] });
    const extra = calculateFurnitureCost(con, CATALOG).total - calculateFurnitureCost(sin, CATALOG).total;
    expect(extra).toBeCloseTo(2 * 0.297 * 0.797 * 10_000, 6);
    const lineas = calculateFurnitureCost(con, CATALOG).lines.filter(
      (l) => l.kind === 'board' && l.panelId.startsWith('front-'),
    );
    expect(lineas).toHaveLength(2);
  });

  it('con material de frentes más caro, el costo usa su precio', () => {
    const con = referencia({
      fronts: { c1: [puerta('a', 0.8)] },
      materialConfig: {
        defaultMaterialId: 'mat-a',
        frontsMaterialId: 'mat-g',
        overrides: { panels: {}, shelves: {}, compartments: {}, fronts: {} },
      },
    });
    const sin = referencia();
    const extra = calculateFurnitureCost(con, CATALOG).total - calculateFurnitureCost(sin, CATALOG).total;
    expect(extra).toBeCloseTo(0.297 * 0.797 * 30_000, 6);
  });
});
