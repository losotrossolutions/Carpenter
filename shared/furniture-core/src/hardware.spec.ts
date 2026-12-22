import { buildCutList } from './cutList';
import { hardwareList, mergeHardwareLists, normalizeHardwareConfig, slideForDepth } from './hardware';
import { slideFamilies } from './hardwareCatalog';
import { furnitureWarnings } from './fronts';
import { buildFurniturePanels } from './geometry';
import { normalizeFurnitureModule } from './structure';
import type {
  BoardMaterialRef,
  FrontZone,
  FurnitureCatalog,
  FurnitureFronts,
  FurnitureModule,
  HardwareRef,
} from './types';

const BOARDS: BoardMaterialRef[] = [
  { id: 'hdf', name: 'Fibrofácil', thickness: 0.003, pricePerM2: 6_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
  { id: 'mel', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 10_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
  { id: 'rob', name: 'Roble', thickness: 0.018, pricePerM2: 20_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
];

const HINGE: HardwareRef = {
  id: 'h-bisagra',
  name: 'Bisagra cazoleta 35 mm cierre suave',
  kind: 'hinge',
  price: 850,
  unit: 'unit',
  lengthM: null,
  family: null,
  sideClearanceM: null,
};
const HANDLE: HardwareRef = {
  id: 'h-manija',
  name: 'Manija barral 128 mm',
  kind: 'handle',
  price: 1_200,
  unit: 'unit',
  lengthM: null,
  family: null,
  sideClearanceM: null,
};
/** Familia del seed: telescópica 45 de 0,30 a 0,55 cada 0,05, por par, holgura 12,5 mm. */
const SLIDES: HardwareRef[] = [0.3, 0.35, 0.4, 0.45, 0.5, 0.55].map((len) => ({
  id: `h-corredera-${Math.round(len * 100)}`,
  name: `Corredera telescópica 45 de ${Math.round(len * 1000)} mm`,
  kind: 'slide',
  price: 4_000 + len * 1_000,
  unit: 'pair',
  lengthM: len,
  family: 'telescopica-45',
  sideClearanceM: 0.0125,
}));
const HARDWARE: HardwareRef[] = [HINGE, HANDLE, ...SLIDES];
const CATALOG: FurnitureCatalog = { boards: BOARDS, edges: [], hardware: HARDWARE };

const puerta = (id: string, height: number, hinge: FrontZone['hinge'] = 'left'): FrontZone => ({
  id,
  height,
  kind: 'door',
  hinge,
});
const cajon = (id: string, height: number): FrontZone => ({ id, height, kind: 'drawer' });

/** Cajonera 0,50 × 0,72 × 0,56, 18 mm, trasera clavada de 3 mm, 1 vano con 3 cajones iguales. */
function cajonera(over: Partial<FurnitureModule> = {}, catalog = CATALOG): FurnitureModule {
  return normalizeFurnitureModule(
    {
      id: 'cajonera',
      type: 'drawer_unit',
      width: 0.5,
      height: 0.72,
      depth: 0.56,
      thickness: 0.018,
      compartments: [{ id: 'c1', width: 0.5, sections: [{ id: 's1', height: 0.72 }] }],
      hasBackPanel: true,
      posX: 0,
      posZ: 0,
      frameColor: '#8b7355',
      fronts: { c1: [cajon('a', 0.24), cajon('b', 0.24), cajon('c', 0.24)] },
      ...over,
    },
    catalog,
  );
}

/** Mueble bajo de referencia: 0,60 × 0,80 × 0,50 con dos vanos de 0,30 y una puerta por vano. */
function bajo(fronts?: FurnitureFronts, over: Partial<FurnitureModule> = {}): FurnitureModule {
  return normalizeFurnitureModule(
    {
      id: 'bajo',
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
      fronts: fronts ?? { c1: [puerta('a', 0.8, 'left')], c2: [puerta('b', 0.8, 'right')] },
      ...over,
    },
    CATALOG,
  );
}

const pieza = (mod: FurnitureModule, id: string) => {
  const p = buildCutList(mod, CATALOG).find((x) => x.panelId === id);
  if (!p) throw new Error(`falta la pieza ${id}`);
  return p;
};

describe('normalizeHardwareConfig', () => {
  it('una clave ausente toma el valor por defecto del catálogo', () => {
    expect(normalizeHardwareConfig({}, CATALOG)).toEqual({
      hingeId: HINGE.id,
      slideFamily: 'telescopica-45',
      handleId: HANDLE.id,
    });
    expect(normalizeHardwareConfig(undefined, CATALOG)).toEqual(normalizeHardwareConfig({}, CATALOG));
  });

  it('un null explícito se conserva (sin bisagra, sin correderas, sin manija)', () => {
    const cfg = { hingeId: null, slideFamily: null, handleId: null };
    expect(normalizeHardwareConfig(cfg, CATALOG)).toEqual(cfg);
  });

  it('un id inexistente o de otro tipo, o una familia desconocida, pasa a null', () => {
    expect(
      normalizeHardwareConfig(
        { hingeId: 'fantasma', slideFamily: 'otra', handleId: HINGE.id },
        CATALOG,
      ),
    ).toEqual({ hingeId: null, slideFamily: null, handleId: null });
  });

  it('con el catálogo de herrajes vacío conserva lo que haya y no inventa valores', () => {
    const vacio = { hardware: [] };
    expect(
      normalizeHardwareConfig({ hingeId: 'x', slideFamily: 'f', handleId: null }, vacio),
    ).toEqual({ hingeId: 'x', slideFamily: 'f', handleId: null });
    expect(normalizeHardwareConfig({}, vacio)).toEqual({
      hingeId: null,
      slideFamily: null,
      handleId: null,
    });
  });

  it('es idempotente', () => {
    for (const raw of [undefined, {}, { hingeId: null }, { hingeId: 'fantasma', slideFamily: 3 }]) {
      const once = normalizeHardwareConfig(raw, CATALOG);
      expect(normalizeHardwareConfig(once, CATALOG)).toEqual(once);
    }
  });

  it('normalizeFurnitureModule rellena hardwareConfig en datos viejos', () => {
    expect(bajo().hardwareConfig).toEqual({
      hingeId: HINGE.id,
      slideFamily: 'telescopica-45',
      handleId: HANDLE.id,
    });
  });
});

describe('elección de corredera', () => {
  it('lista las familias y elige la más larga que entre en fondo − 0,01', () => {
    expect(slideFamilies(CATALOG)).toEqual(['telescopica-45']);
    expect(slideForDepth(CATALOG, 'telescopica-45', 0.557)?.lengthM).toBe(0.5);
    expect(slideForDepth(CATALOG, 'telescopica-45', 0.56)?.lengthM).toBe(0.55);
    expect(slideForDepth(CATALOG, 'telescopica-45', 0.31)?.lengthM).toBe(0.3);
    expect(slideForDepth(CATALOG, 'telescopica-45', 0.3)).toBeNull();
    expect(slideForDepth(CATALOG, 'otra', 0.6)).toBeNull();
  });

  it('a igual largo gana la de menor nombre', () => {
    const a = { ...SLIDES[4], id: 'a', name: 'A' };
    const b = { ...SLIDES[4], id: 'b', name: 'B' };
    expect(slideForDepth({ hardware: [b, a] }, 'telescopica-45', 0.6)?.id).toBe('a');
  });
});

describe('caja de cajón', () => {
  const mod = cajonera();

  it('cajonera 0,50 × 0,72 × 0,56: corredera de 0,50 y caja de ancho 0,439', () => {
    const lateral = pieza(mod, 'drawer-c1-z0-side-l');
    const lateralD = pieza(mod, 'drawer-c1-z0-side-r');
    const frente = pieza(mod, 'drawer-c1-z0-front');
    const trasera = pieza(mod, 'drawer-c1-z0-back');
    const fondo = pieza(mod, 'drawer-c1-z0-bottom');

    // Laterales: largo = corredera (Z), ancho = alto de la caja (0,237 − 0,06).
    for (const p of [lateral, lateralD]) {
      expect(p.role).toBe('drawerSide');
      expect(p.label).toBe('Lateral de cajón');
      expect(p.finishedLengthM).toBe(0.5);
      expect(p.finishedWidthM).toBe(0.177);
      expect(p.thicknessM).toBe(0.018);
      expect(p.materialId).toBe('mel');
    }
    expect(frente.role).toBe('drawerBox');
    expect(frente.label).toBe('Frente interior');
    expect(trasera.label).toBe('Contrafrente');
    for (const p of [frente, trasera]) {
      expect(p.finishedLengthM).toBe(0.403);
      expect(p.finishedWidthM).toBe(0.177);
      expect(p.thicknessM).toBe(0.018);
    }
    expect(fondo.role).toBe('drawerBottom');
    expect(fondo.label).toBe('Fondo de cajón');
    expect(fondo.finishedLengthM).toBe(0.439);
    expect(fondo.finishedWidthM).toBe(0.5);
    expect(fondo.thicknessM).toBe(0.003);
    expect(fondo.materialId).toBe('hdf');
  });

  it('genera 5 piezas por cajón, 15 en total, con ids estables', () => {
    const ids = buildFurniturePanels(mod, CATALOG)
      .filter((p) => p.id.startsWith('drawer-'))
      .map((p) => p.id);
    expect(ids).toHaveLength(15);
    expect(ids.slice(0, 5)).toEqual(
      ['side-l', 'side-r', 'front', 'back', 'bottom'].map((s) => `drawer-c1-z0-${s}`),
    );
    expect(ids).toContain('drawer-c1-z2-bottom');
  });

  it('las cajas quedan dentro del cuerpo, centradas y 5 mm sobre el piso de su zona', () => {
    const panels = buildFurniturePanels(mod, CATALOG);
    const get = (id: string) => panels.find((p) => p.id === id)!;
    const fondo0 = get('drawer-c1-z0-bottom');
    // Piso de la zona 0 = base (18 mm) + 5 mm; el fondo de 3 mm va debajo de la caja.
    expect(fondo0.position[1] - fondo0.size[1] / 2).toBeCloseTo(0.023, 9);
    expect(fondo0.position[0]).toBeCloseTo(0, 9);
    const z1 = get('drawer-c1-z1-bottom');
    expect(z1.position[1] - z1.size[1] / 2).toBeCloseTo(0.24 + 0.005, 9);
    // Frente de la caja contra la cara delantera del cuerpo; la trasera, a L hacia atrás.
    const frente = get('drawer-c1-z0-front');
    expect(frente.position[2] + frente.size[2] / 2).toBeCloseTo(0.28, 9);
    const trasera = get('drawer-c1-z0-back');
    expect(trasera.position[2] - trasera.size[2] / 2).toBeCloseTo(0.28 - 0.5, 9);
    for (const p of panels.filter((x) => x.id.startsWith('drawer-'))) {
      expect(Math.abs(p.position[0]) + p.size[0] / 2).toBeLessThanOrEqual(0.5 / 2 - 0.018 + 1e-9);
    }
  });

  it('cantos por defecto: L1 en laterales, frente y contrafrente; el fondo sin canto', () => {
    const cat: FurnitureCatalog = {
      ...CATALOG,
      edges: [{ id: 'pvc', name: 'PVC', thickness: 0.002, discount: true, pricePerMeter: 1_000 }],
    };
    const conCanto = cajonera({
      edgeConfig: { defaultEdgeBandingId: 'pvc', overrides: {} },
    }, cat);
    const piezas = buildCutList(conCanto, cat);
    const bordes = (id: string) => piezas.find((p) => p.panelId === id)!.edges;
    for (const id of ['side-l', 'side-r', 'front', 'back']) {
      expect(bordes(`drawer-c1-z0-${id}`)).toEqual({ L1: 'pvc', L2: null, A1: null, A2: null });
    }
    expect(bordes('drawer-c1-z0-bottom')).toEqual({ L1: null, L2: null, A1: null, A2: null });
  });

  it('un override de canto sobre una pieza de caja sobrevive a la normalización', () => {
    const cat: FurnitureCatalog = {
      ...CATALOG,
      edges: [{ id: 'pvc', name: 'PVC', thickness: 0.002, discount: true, pricePerMeter: 1_000 }],
    };
    const mod2 = cajonera({
      edgeConfig: {
        defaultEdgeBandingId: 'pvc',
        overrides: { 'drawer-c1-z1-front': { L1: null }, 'drawer-c1-z9-front': { L1: null } },
      },
    }, cat);
    expect(Object.keys(mod2.edgeConfig!.overrides)).toEqual(['drawer-c1-z1-front']);
  });

  it('el material de la caja sale de construction.drawers.boxMaterialId; el fondo, de la trasera', () => {
    const roble = cajonera({
      construction: {
        back: { type: 'nailed', thickness: 0.003, grooveDepth: 0.008, grooveOffset: 0.015 },
        shelves: { frontSetback: 0.02, widthClearance: 0.001 },
        fronts: { gap: 0.003 },
        drawers: { heightReduction: 0.06, boxMaterialId: 'rob' },
      },
    });
    expect(pieza(roble, 'drawer-c1-z0-side-l').materialId).toBe('rob');
    expect(pieza(roble, 'drawer-c1-z0-front').materialId).toBe('rob');
    expect(pieza(roble, 'drawer-c1-z0-bottom').materialId).toBe('hdf');
  });

  it('heightReduction cambia el alto de la caja (mínimo 0,06)', () => {
    const baja = cajonera({
      construction: {
        back: { type: 'nailed', thickness: 0.003, grooveDepth: 0.008, grooveOffset: 0.015 },
        shelves: { frontSetback: 0.02, widthClearance: 0.001 },
        fronts: { gap: 0.003 },
        drawers: { heightReduction: 0.1 },
      },
    });
    expect(pieza(baja, 'drawer-c1-z0-side-l').finishedWidthM).toBe(0.137);
  });

  it('con fondo interior de 0,28 no hay corredera: sin caja y con aviso', () => {
    const chico = cajonera({ depth: 0.283 });
    const ids = buildFurniturePanels(chico, CATALOG).map((p) => p.id);
    expect(ids.some((id) => id.startsWith('drawer-'))).toBe(false);
    expect(ids).toContain('front-c1-z0');
    const avisos = furnitureWarnings(chico, CATALOG);
    expect(avisos.find((a) => a.code === 'no-slide')?.message).toBe(
      'No hay corredera para un fondo de 280 mm',
    );
    expect(hardwareList(chico, CATALOG).filter((i) => i.kind === 'slide')).toEqual([]);
  });

  it('sin familia de correderas no hay caja y se avisa que hay que elegir una', () => {
    const sinFamilia = cajonera({
      hardwareConfig: { hingeId: HINGE.id, slideFamily: null, handleId: HANDLE.id },
    });
    expect(
      buildFurniturePanels(sinFamilia, CATALOG).some((p) => p.id.startsWith('drawer-')),
    ).toBe(false);
    const aviso = furnitureWarnings(sinFamilia, CATALOG).find((a) => a.code === 'no-slide-family');
    expect(aviso?.message).toBe('Elegí una familia de correderas para armar las cajas de los cajones.');
  });

  it('sin catálogo de herrajes no hay cajas ni avisos de corredera', () => {
    expect(
      buildFurniturePanels(cajonera(), { boards: BOARDS }).some((p) => p.id.startsWith('drawer-')),
    ).toBe(false);
    expect(furnitureWarnings(cajonera()).some((a) => a.code === 'no-slide')).toBe(false);
  });

  it('con la corredera correcta no hay avisos de corredera', () => {
    expect(furnitureWarnings(mod, CATALOG).map((a) => a.code)).toEqual([]);
  });

  it('datos viejos sin frentes ni hardwareConfig: mismo despiece que antes', () => {
    const viejo = bajo({});
    const piezas = buildCutList(viejo, CATALOG);
    expect(piezas.map((p) => p.panelId)).toEqual([
      'panel-left',
      'panel-right',
      'panel-bottom',
      'panel-top',
      'panel-back',
      'separator-1',
    ]);
    expect(hardwareList(viejo, CATALOG)).toEqual([]);
  });
});

describe('hardwareList', () => {
  it('cajonera: 3 pares de correderas de 0,50 y 3 manijas', () => {
    const lista = hardwareList(cajonera(), CATALOG);
    expect(lista).toEqual([
      {
        hardwareId: 'h-corredera-50',
        name: 'Corredera telescópica 45 de 500 mm',
        kind: 'slide',
        qty: 3,
        unit: 'pair',
      },
      { hardwareId: HANDLE.id, name: HANDLE.name, kind: 'handle', qty: 3, unit: 'unit' },
    ]);
  });

  it('mueble bajo con dos puertas: 4 bisagras y 2 manijas', () => {
    expect(hardwareList(bajo(), CATALOG)).toEqual([
      { hardwareId: HINGE.id, name: HINGE.name, kind: 'hinge', qty: 4, unit: 'unit' },
      { hardwareId: HANDLE.id, name: HANDLE.name, kind: 'handle', qty: 2, unit: 'unit' },
    ]);
  });

  it('una puerta doble suma 2 hojas: 4 bisagras y 2 manijas', () => {
    const doble = bajo(
      { c1: [puerta('a', 0.8, 'double')] },
      {
        compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.8 }] }],
      },
    );
    const lista = hardwareList(doble, CATALOG);
    expect(lista.find((i) => i.kind === 'hinge')?.qty).toBe(4);
    expect(lista.find((i) => i.kind === 'handle')?.qty).toBe(2);
  });

  it('columna de 2,00 m con 3 puertas a todo el alto: 12 bisagras', () => {
    const columna = normalizeFurnitureModule(
      {
        id: 'col',
        type: 'tall_cabinet',
        width: 0.9,
        height: 2,
        depth: 0.5,
        thickness: 0.018,
        compartments: [
          { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 2 }] },
          { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 2 }] },
          { id: 'c3', width: 0.3, sections: [{ id: 's3', height: 2 }] },
        ],
        hasBackPanel: true,
        posX: 0,
        posZ: 0,
        frameColor: '#8b7355',
        fronts: {
          c1: [puerta('a', 2, 'left')],
          c2: [puerta('b', 2, 'right')],
          c3: [puerta('c', 2, 'right')],
        },
      },
      CATALOG,
    );
    expect(hardwareList(columna, CATALOG).find((i) => i.kind === 'hinge')?.qty).toBe(12);
  });

  it('un cajón con frente de más de 0,60 m lleva 2 manijas', () => {
    const ancho = cajonera({
      width: 0.8,
      compartments: [{ id: 'c1', width: 0.8, sections: [{ id: 's1', height: 0.72 }] }],
    });
    expect(hardwareList(ancho, CATALOG).find((i) => i.kind === 'handle')?.qty).toBe(6);
  });

  it('una entrada null de la configuración no suma nada', () => {
    const sin = bajo(undefined, {
      hardwareConfig: { hingeId: null, slideFamily: null, handleId: null },
    });
    expect(hardwareList(sin, CATALOG)).toEqual([]);
    const sinManija = cajonera({
      hardwareConfig: { hingeId: HINGE.id, slideFamily: 'telescopica-45', handleId: null },
    });
    expect(hardwareList(sinManija, CATALOG).map((i) => i.kind)).toEqual(['slide']);
  });

  it('mueve las cantidades de bisagras con el alto de la hoja', () => {
    // 1,0 m de alto: la hoja mide 0,997 → 3 bisagras.
    const alto = bajo(
      { c1: [puerta('a', 1, 'left')], c2: [puerta('b', 1, 'right')] },
      { height: 1 },
    );
    expect(hardwareList(alto, CATALOG).find((i) => i.kind === 'hinge')?.qty).toBe(6);
  });

  it('mergeHardwareLists suma por herraje y conserva el orden', () => {
    const merged = mergeHardwareLists([hardwareList(bajo(), CATALOG), hardwareList(cajonera(), CATALOG)]);
    expect(merged.map((i) => [i.kind, i.qty])).toEqual([
      ['hinge', 4],
      ['slide', 3],
      ['handle', 5],
    ]);
  });
});
