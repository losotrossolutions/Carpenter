import {
  DEFAULT_EDGE_SIDES,
  inheritedEdge,
  normalizeEdgeConfig,
  resolvePanelEdges,
  setPanelEdge,
} from './edges';
import { normalizeFurnitureModule } from './structure';
import type { EdgeConfig, FurnitureCatalog, FurnitureModule } from './types';

const PVC2 = 'edge-2';
const PVC04 = 'edge-04';

const CATALOG: FurnitureCatalog = {
  boards: [{ id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 24_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false }],
  hardware: [],
  edges: [
    { id: PVC2, name: 'PVC 2 mm', thickness: 0.002, discount: true, pricePerMeter: 1_000 },
    { id: PVC04, name: 'PVC 0,4 mm', thickness: 0.0004, discount: false, pricePerMeter: 400 },
  ],
};

/** Mueble de referencia con tres vanos (dos tabiques) y una balda en el primero. */
function mueble(over: Partial<FurnitureModule> = {}): FurnitureModule {
  return {
    id: 'm1',
    type: 'base_cabinet',
    width: 0.9,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    compartments: [
      {
        id: 'c1',
        width: 0.3,
        sections: [
          { id: 's1', height: 0.382 },
          { id: 's2', height: 0.382 },
        ],
      },
      { id: 'c2', width: 0.3, sections: [{ id: 's3', height: 0.764 }] },
      { id: 'c3', width: 0.3, sections: [{ id: 's4', height: 0.764 }] },
    ],
    ...over,
  };
}

describe('cantos por defecto por rol', () => {
  it('L1 en laterales, base, tapa, tabiques y baldas; la trasera sin canto', () => {
    expect(DEFAULT_EDGE_SIDES.sideLeft).toEqual(['L1']);
    expect(DEFAULT_EDGE_SIDES.sideRight).toEqual(['L1']);
    expect(DEFAULT_EDGE_SIDES.top).toEqual(['L1']);
    expect(DEFAULT_EDGE_SIDES.bottom).toEqual(['L1']);
    expect(DEFAULT_EDGE_SIDES.divider).toEqual(['L1']);
    expect(DEFAULT_EDGE_SIDES.shelf).toEqual(['L1']);
    expect(DEFAULT_EDGE_SIDES.back).toEqual([]);
  });

  it('inheritedEdge devuelve el tapacanto del mueble solo en los lados del rol', () => {
    const cfg: EdgeConfig = { defaultEdgeBandingId: PVC2, overrides: {} };
    expect(inheritedEdge(cfg, 'sideLeft', 'L1')).toBe(PVC2);
    expect(inheritedEdge(cfg, 'sideLeft', 'L2')).toBeNull();
    expect(inheritedEdge(cfg, 'back', 'L1')).toBeNull();
  });
});

describe('normalizeEdgeConfig', () => {
  it('rellena los valores por defecto con datos viejos o basura', () => {
    const vacio = { defaultEdgeBandingId: null, overrides: {} };
    expect(normalizeEdgeConfig(mueble(), undefined, CATALOG)).toEqual(vacio);
    expect(normalizeEdgeConfig(mueble(), 'basura', CATALOG)).toEqual(vacio);
    expect(normalizeEdgeConfig(mueble(), { overrides: 3 }, CATALOG)).toEqual(vacio);
  });

  it('descarta ids de tapacanto inexistentes, lados desconocidos y piezas sin lados', () => {
    const cfg = normalizeEdgeConfig(
      mueble(),
      {
        defaultEdgeBandingId: 'fantasma',
        overrides: {
          'panel-left': { L1: 'fantasma', L2: PVC2, X9: PVC2, A1: null },
          'panel-right': { L1: 'fantasma' },
          'panel-top': { L1: 7 },
        },
      },
      CATALOG,
    );
    expect(cfg.defaultEdgeBandingId).toBeNull();
    expect(cfg.overrides).toEqual({ 'panel-left': { L2: PVC2, A1: null } });
  });

  it('descarta las piezas que ya no existen', () => {
    const mod = mueble();
    const over = { L1: PVC2 };
    const cfg = normalizeEdgeConfig(
      mod,
      {
        defaultEdgeBandingId: PVC2,
        overrides: {
          'separator-1': over,
          'separator-2': over,
          'separator-3': over,
          'shelf-b0-c1': over,
          'shelf-b1-c1': over,
          'shelf-b0-c2': over,
          'comp-hit-s0-c1': over,
          'panel-back': over,
        },
      },
      CATALOG,
    );
    expect(Object.keys(cfg.overrides).sort()).toEqual([
      'panel-back',
      'separator-1',
      'separator-2',
      'shelf-b0-c1',
    ]);
    const sinFondo = normalizeEdgeConfig(
      { ...mod, construction: { ...normalizeFurnitureModule(mod, CATALOG).construction!, back: { ...normalizeFurnitureModule(mod, CATALOG).construction!.back, type: 'none' } } },
      cfg,
      CATALOG,
    );
    expect(sinFondo.overrides['panel-back']).toBeUndefined();
  });

  it('sin catálogo de tapacantos cargado conserva los ids', () => {
    const cfg = normalizeEdgeConfig(
      mueble(),
      { defaultEdgeBandingId: PVC2, overrides: { 'panel-left': { L2: PVC04 } } },
      { edges: [] },
    );
    expect(cfg).toEqual({ defaultEdgeBandingId: PVC2, overrides: { 'panel-left': { L2: PVC04 } } });
  });

  it('es idempotente y no comparte objetos con la entrada', () => {
    const raw = { defaultEdgeBandingId: PVC2, overrides: { 'panel-left': { L2: PVC04 } } };
    const once = normalizeEdgeConfig(mueble(), raw, CATALOG);
    expect(normalizeEdgeConfig(mueble(), once, CATALOG)).toEqual(once);
    expect(once.overrides['panel-left']).not.toBe(raw.overrides['panel-left']);
  });

  it('normalizeFurnitureModule rellena edgeConfig y lo conserva al renormalizar', () => {
    const viejo = normalizeFurnitureModule(mueble(), CATALOG);
    expect(viejo.edgeConfig).toEqual({ defaultEdgeBandingId: null, overrides: {} });
    const con = normalizeFurnitureModule(
      mueble({ edgeConfig: { defaultEdgeBandingId: PVC2, overrides: { 'separator-2': { A1: PVC04 } } } }),
      CATALOG,
    );
    expect(con.edgeConfig?.overrides['separator-2']).toEqual({ A1: PVC04 });
    expect(normalizeFurnitureModule(con, CATALOG)).toEqual(con);
  });
});

describe('resolvePanelEdges y setPanelEdge', () => {
  const lateral = { id: 'panel-left', role: 'sideLeft' } as const;

  it('hereda el defecto en L1 y deja el resto sin canto', () => {
    const mod = mueble({ edgeConfig: { defaultEdgeBandingId: PVC2, overrides: {} } });
    expect(resolvePanelEdges(mod, lateral, CATALOG)).toEqual({
      L1: PVC2,
      L2: null,
      A1: null,
      A2: null,
    });
  });

  it('una excepción null quita el canto heredado y un id lo agrega', () => {
    const mod = mueble({
      edgeConfig: {
        defaultEdgeBandingId: PVC2,
        overrides: { 'panel-left': { L1: null, A2: PVC04 } },
      },
    });
    expect(resolvePanelEdges(mod, lateral, CATALOG)).toEqual({
      L1: null,
      L2: null,
      A1: null,
      A2: PVC04,
    });
  });

  it('un id fuera del catálogo cuenta como sin canto', () => {
    const mod = mueble({ edgeConfig: { defaultEdgeBandingId: 'otro', overrides: {} } });
    expect(resolvePanelEdges(mod, lateral, CATALOG).L1).toBeNull();
  });

  it('setPanelEdge no muta y quita la excepción si coincide con lo heredado', () => {
    const base: EdgeConfig = { defaultEdgeBandingId: PVC2, overrides: {} };
    const sinL1 = setPanelEdge(base, lateral, 'L1', null);
    expect(sinL1.overrides).toEqual({ 'panel-left': { L1: null } });
    expect(base.overrides).toEqual({});
    const conA1 = setPanelEdge(sinL1, lateral, 'A1', PVC04);
    expect(conA1.overrides['panel-left']).toEqual({ L1: null, A1: PVC04 });
    const vuelta = setPanelEdge(setPanelEdge(conA1, lateral, 'L1', PVC2), lateral, 'A1', null);
    expect(vuelta).toEqual(base);
  });
});
