import { buildCutList } from './cutList';
import {
  DEFAULT_HINGE_DRILLING,
  DEFAULT_SLIDE_DRILLING,
  HINGE_CUP,
  pieceMachining,
  resolveHingeDrilling,
  resolveSlideDrilling,
  SHELF_PIN,
  slideHolesFromFrontM,
  type MachiningOp,
} from './machining';
import { bajo, CATALOG, muebleA, muebleB } from './referenceCabinet.fixture';
import { normalizeFurnitureModule } from './structure';
import { defaultFrontsForTemplate } from './templates';
import type {
  FrontZone,
  FurnitureCatalog,
  FurnitureModule,
  HingeDrilling,
  SlideDrilling,
} from './types';

const mm = (m: number): number => Math.round(m * 1e4) / 10;

const opMm = (op: MachiningOp) =>
  op.kind === 'drill'
    ? { x: mm(op.x), y: mm(op.y), d: mm(op.diameterM), depth: mm(op.depthM) }
    : {
        x: mm(op.x),
        y: mm(op.y),
        sizeX: mm(op.sizeX),
        sizeY: mm(op.sizeY),
        depth: mm(op.depthM),
      };

function mecanizado(mod: FurnitureModule, panelId: string, catalog: FurnitureCatalog = CATALOG) {
  const piece = buildCutList(mod, catalog).find((p) => p.panelId === panelId);
  if (!piece) throw new Error(`falta la pieza ${panelId}`);
  const m = pieceMachining(mod, piece, catalog);
  return { piece, ref: m.ref, mirrored: m.mirrored, ops: m.ops.map(opMm) };
}

const cazoleta = (x: number, y: number) => ({ x, y, d: 35, depth: 13 });

/** Agujero Ø5 de placa o corredera (12 mm, u 8 mm en tabiques). */
const agujero = (x: number, y: number, depth = 12) => ({ x, y, d: 5, depth });

/** Soporte de balda Ø5. */
const soporte = (x: number, y: number, depth = 10) => ({ x, y, d: 5, depth });

const ranura = (largo: number) => ({ x: 0, y: 480, sizeX: largo, sizeY: 3, depth: 8 });

/** Operaciones de la cara 2 en mm (undefined si la pieza no la tiene). */
function cara2(mod: FurnitureModule, panelId: string) {
  const piece = buildCutList(mod, CATALOG).find((p) => p.panelId === panelId);
  if (!piece) throw new Error(`falta la pieza ${panelId}`);
  const face2 = pieceMachining(mod, piece, CATALOG).face2;
  return face2 && { mirrored: face2.mirrored, ops: face2.ops.map(opMm) };
}

/** Bajo de referencia con una puerta de `altoFinalM` abajo del vano izquierdo. */
function conPuerta(altoFinalM: number): FurnitureModule {
  const base = bajo();
  const zonas: FrontZone[] = [
    { id: 'a', height: altoFinalM + 0.003, kind: 'door', hinge: 'left' },
    { id: 'b', height: 1.5 - altoFinalM - 0.003, kind: 'open' },
  ];
  return normalizeFurnitureModule(
    {
      ...base,
      height: 1.5,
      compartments: base.compartments.map((c) => ({
        ...c,
        sections: [{ id: c.sections[0].id, height: 1.5 }],
      })),
      fronts: { c1: zonas },
    },
    CATALOG,
  );
}

describe('pieceMachining', () => {
  it('puerta izquierda: reflejada, dos cazoletas Ø35 en (273; 98) y (273; 695)', () => {
    const m = mecanizado(bajo(), 'front-c1-z0');
    expect([mm(m.piece.lengthM), mm(m.piece.widthM)]).toEqual([293, 793]);
    expect(m.ref).toBe('bajo:front-c1-z0');
    expect(m.mirrored).toBe(true);
    expect(m.ops).toEqual([cazoleta(273, 98), cazoleta(273, 695)]);
  });

  it('puerta derecha: cazoletas en (20; 98) y (20; 695)', () => {
    const m = mecanizado(bajo(), 'front-c2-z0');
    expect(m.mirrored).toBe(true);
    expect(m.ops).toEqual([cazoleta(20, 98), cazoleta(20, 695)]);
  });

  it('puerta doble: la hoja -l lleva las bisagras a la izquierda y la -r a la derecha', () => {
    const mod = normalizeFurnitureModule(
      {
        ...bajo(),
        compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.8 }] }],
        fronts: { c1: [{ id: 'a', height: 0.8, kind: 'door', hinge: 'double' }] },
      },
      CATALOG,
    );
    expect(mecanizado(mod, 'front-c1-z0-l').ops).toEqual([cazoleta(273, 98), cazoleta(273, 695)]);
    expect(mecanizado(mod, 'front-c1-z0-r').ops).toEqual([cazoleta(20, 98), cazoleta(20, 695)]);
  });

  it.each([
    ['panel-left', 800, true, [714.5, 682.5, 117.5, 85.5]],
    ['panel-right', 800, false, [85.5, 117.5, 682.5, 714.5]],
    ['panel-top', 564, true, []],
    ['panel-bottom', 564, false, []],
  ])(
    '%s: ranura de y 480 a 483 en todo el largo (%i mm), con las placas en los laterales',
    (panelId, largo, mirrored, placas) => {
      const m = mecanizado(bajo(), panelId);
      expect(m.mirrored).toBe(mirrored);
      expect(m.ops).toEqual([...placas.map((x) => agujero(x, 35)), ranura(largo)]);
    },
  );

  it('el tabique y el fondo no tienen mecanizados', () => {
    for (const panelId of ['separator-1', 'panel-back']) {
      const m = mecanizado(bajo(), panelId);
      expect(m.mirrored).toBe(false);
      expect(m.ops).toEqual([]);
    }
  });

  it.each([
    [1.2, [100, 600, 1100]],
    [0.3, [75, 225]],
    [0.1, [25, 75]],
    [0.099, []],
  ])('puerta de %d m de alto final: cazoletas a %j mm del borde terminado', (alto, centros) => {
    const m = mecanizado(conPuerta(alto), 'front-c1-z0');
    expect(mm(m.piece.finishedWidthM)).toBe(mm(alto));
    // La pieza cortada empieza 2 mm (el PVC de L1) por encima del borde terminado.
    expect(m.ops.map((op) => Math.round((op.y + 2) * 10) / 10)).toEqual(centros);
  });

  it('con trasera clavada no hay ranuras', () => {
    const base = bajo();
    const mod = normalizeFurnitureModule(
      {
        ...base,
        construction: {
          ...base.construction!,
          back: { ...base.construction!.back, type: 'nailed' },
        },
      },
      CATALOG,
    );
    for (const panelId of ['panel-left', 'panel-right', 'panel-top', 'panel-bottom']) {
      expect(mecanizado(mod, panelId).ops.filter((op) => 'sizeX' in op)).toEqual([]);
    }
  });

  it('con PVC 0,4 mm sin discount la cazoleta queda a 22 mm del canto de la pieza cortada', () => {
    const catalog: FurnitureCatalog = {
      ...CATALOG,
      edges: [
        { id: 'pvc2', name: 'PVC 0,4 mm', thickness: 0.0004, discount: false, pricePerMeter: 500 },
      ],
    };
    const izq = mecanizado(bajo(), 'front-c1-z0', catalog);
    expect([mm(izq.piece.lengthM), mm(izq.piece.widthM)]).toEqual([297, 797]);
    expect(izq.ops).toEqual([cazoleta(275, 100), cazoleta(275, 697)]);
    const der = mecanizado(bajo(), 'front-c2-z0', catalog);
    expect(der.ops).toEqual([cazoleta(22, 100), cazoleta(22, 697)]);
  });
});

describe('medidas de perforación por defecto', () => {
  it('bisagras, correderas y soportes de balda con los valores de la spec 008', () => {
    expect(DEFAULT_HINGE_DRILLING).toEqual({
      cupDiameterM: 0.035,
      cupDepthM: 0.013,
      cupEdgeDistanceM: 0.022,
      endOffsetM: 0.1,
      plateSetbackM: 0.037,
      plateHoleSpacingM: 0.032,
      plateHoleDiameterM: 0.005,
      plateHoleDepthM: 0.012,
    });
    expect(DEFAULT_SLIDE_DRILLING).toEqual({
      axisHeightM: 0.0225,
      holesFromFrontM: null,
      holeDiameterM: 0.005,
      holeDepthM: 0.012,
    });
    expect(SHELF_PIN).toEqual({ diameterM: 0.005, depthM: 0.01, setbackM: 0.037, belowM: 0.005 });
  });

  it('HINGE_CUP es el alias de la cazoleta más el alto mínimo de puerta', () => {
    expect(HINGE_CUP).toEqual({
      diameterM: DEFAULT_HINGE_DRILLING.cupDiameterM,
      depthM: DEFAULT_HINGE_DRILLING.cupDepthM,
      edgeDistanceM: DEFAULT_HINGE_DRILLING.cupEdgeDistanceM,
      endOffsetM: DEFAULT_HINGE_DRILLING.endOffsetM,
      minDoorHeightM: 0.1,
    });
  });
});

describe('slideHolesFromFrontM: sistema 32', () => {
  it.each([
    [0.3, [37, 261]],
    [0.45, [37, 229, 421]],
    [0.5, [37, 229, 453]],
  ])('corredera de %d m: agujeros a %j mm del frente', (largo, agujeros) => {
    expect(slideHolesFromFrontM(largo).map(mm)).toEqual(agujeros);
  });

  it('con holesFromFrontM cargado, usa esas distancias', () => {
    expect(
      slideHolesFromFrontM(0.5, { ...DEFAULT_SLIDE_DRILLING, holesFromFrontM: [0.037, 0.261] }),
    ).toEqual([0.037, 0.261]);
  });
});

/** Catálogo de referencia con medidas de perforación cargadas en un herraje. */
function conDrilling(id: string, drilling: HingeDrilling | SlideDrilling): FurnitureCatalog {
  return {
    ...CATALOG,
    hardware: CATALOG.hardware.map((h) => (h.id === id ? { ...h, drilling } : h)),
  };
}

describe('resolveHingeDrilling y resolveSlideDrilling', () => {
  it.each([
    ['sin herraje', undefined],
    ['con el herraje en null', null],
    ['sin drilling', {}],
    ['con drilling null', { drilling: null }],
  ])('%s: los valores por defecto', (_caso, ref) => {
    expect(resolveHingeDrilling(ref)).toEqual(DEFAULT_HINGE_DRILLING);
    expect(resolveSlideDrilling(ref)).toEqual(DEFAULT_SLIDE_DRILLING);
  });

  it('completa una bisagra parcial', () => {
    expect(resolveHingeDrilling({ drilling: { plateSetbackM: 0.045, endOffsetM: 0 } })).toEqual({
      ...DEFAULT_HINGE_DRILLING,
      plateSetbackM: 0.045,
      endOffsetM: 0,
    });
  });

  it('completa una corredera parcial; holesFromFrontM ausente o null es sistema 32', () => {
    for (const drilling of [{ axisHeightM: 0.03 }, { axisHeightM: 0.03, holesFromFrontM: null }]) {
      expect(resolveSlideDrilling({ drilling })).toEqual({
        ...DEFAULT_SLIDE_DRILLING,
        axisHeightM: 0.03,
      });
    }
    expect(resolveSlideDrilling({ drilling: { holesFromFrontM: [0.037] } }).holesFromFrontM).toEqual(
      [0.037],
    );
  });
});

describe('medidas de perforación del herraje', () => {
  const bisagra = conDrilling('bisagra', { plateSetbackM: 0.045, cupEdgeDistanceM: 0.0225 });

  it('bisagra 45 / 22,5: placas del mueble A en y 43 y cazoletas en x 272,5', () => {
    expect(mecanizado(muebleA(), 'front-c1-z0', bisagra).ops).toEqual([
      cazoleta(272.5, 98),
      cazoleta(272.5, 695),
    ]);
    expect(mecanizado(muebleA(), 'panel-left', bisagra).ops).toEqual([
      agujero(714.5, 43),
      agujero(682.5, 43),
      agujero(117.5, 43),
      agujero(85.5, 43),
      soporte(414, 35),
      soporte(414, 443),
      ranura(800),
    ]);
    expect(mecanizado(muebleA(), 'panel-right', bisagra).ops).toEqual([
      agujero(85.5, 43),
      agujero(117.5, 43),
      agujero(682.5, 43),
      agujero(714.5, 43),
      ranura(800),
    ]);
    expect(mecanizado(muebleA(), 'separator-1', bisagra).ops).toEqual(
      mecanizado(muebleA(), 'separator-1').ops,
    );
  });

  it('corredera [37, 261]: dos agujeros por cajón en el mueble B, en y 35 y 259', () => {
    const corredera = conDrilling('corredera-500', { holesFromFrontM: [0.037, 0.261] });
    for (const [panelId, alturas] of [
      ['panel-left', [671.5, 449.5, 209.5]],
      ['panel-right', [48.5, 270.5, 510.5]],
    ] as const) {
      const ops = mecanizado(muebleB(), panelId, corredera).ops.filter((op) => 'd' in op);
      expect(ops).toEqual(alturas.flatMap((x) => [35, 259].map((y) => agujero(x, y))));
    }
  });
});

describe('sin bisagra (hingeId null)', () => {
  const sinBisagra = (): FurnitureModule => {
    const base = bajo();
    return normalizeFurnitureModule(
      { ...base, hardwareConfig: { ...base.hardwareConfig!, hingeId: null } },
      CATALOG,
    );
  };

  it('las puertas no tienen cazoletas ni nota de perforación', () => {
    for (const panelId of ['front-c1-z0', 'front-c2-z0']) {
      const m = mecanizado(sinBisagra(), panelId);
      expect(m.ops).toEqual([]);
      expect(m.piece.notes).toBeUndefined();
    }
  });

  it('con bisagra la nota mantiene su texto', () => {
    expect(mecanizado(bajo(), 'front-c1-z0').piece.notes).toEqual([
      'Perforación bisagra Ø35 mm a 22 mm del canto (×2), lado izquierdo',
    ]);
  });
});

describe('perforaciones del cuerpo', () => {
  it('mueble A, lateral I reflejado: placas, soportes y la ranura', () => {
    const m = mecanizado(muebleA(), 'panel-left');
    expect(m.mirrored).toBe(true);
    expect(m.ops).toEqual([
      agujero(714.5, 35),
      agujero(682.5, 35),
      agujero(117.5, 35),
      agujero(85.5, 35),
      soporte(414, 35),
      soporte(414, 443),
      ranura(800),
    ]);
  });

  it('mueble A, lateral D: solo las placas y la ranura', () => {
    const m = mecanizado(muebleA(), 'panel-right');
    expect(m.mirrored).toBe(false);
    expect(m.ops).toEqual([
      agujero(85.5, 35),
      agujero(117.5, 35),
      agujero(682.5, 35),
      agujero(714.5, 35),
      ranura(800),
    ]);
  });

  it('mueble A, tabique 1: soportes de 8 mm en la cara 1, sin cara 2', () => {
    const m = mecanizado(muebleA(), 'separator-1');
    expect(m.mirrored).toBe(false);
    expect(m.ops).toEqual([soporte(368, 35, 8), soporte(368, 443, 8)]);
    expect(cara2(muebleA(), 'separator-1')).toBeUndefined();
  });

  it('mueble A: las cazoletas de la puerta izquierda no cambian', () => {
    expect(mecanizado(muebleA(), 'front-c1-z0').ops).toEqual([
      cazoleta(273, 98),
      cazoleta(273, 695),
    ]);
  });

  it.each([
    ['panel-left', true, [671.5, 449.5, 209.5]],
    ['panel-right', false, [48.5, 270.5, 510.5]],
  ])('mueble B, %s: nueve agujeros de corredera de 500 mm', (panelId, mirrored, alturas) => {
    const m = mecanizado(muebleB(), panelId);
    expect(m.mirrored).toBe(mirrored);
    expect(m.ops.filter((op) => 'd' in op)).toEqual(
      alturas.flatMap((x) => [35, 227, 451].map((y) => agujero(x, y))),
    );
  });

  it('columna de 3 vanos: las placas del vano 2 van en la cara 1 del tabique 2', () => {
    const compartments = [1, 2, 3].map((n) => ({
      id: `c${n}`,
      width: 0.2,
      sections: [{ id: `s${n}`, height: 2 }],
    }));
    const columna = normalizeFurnitureModule(
      {
        ...bajo('columna'),
        type: 'tall_cabinet',
        height: 2,
        depth: 0.6,
        compartments,
        fronts: defaultFrontsForTemplate('tall_cabinet', compartments, 2),
      },
      CATALOG,
    );
    expect(mecanizado(columna, 'separator-2').ops).toEqual(
      [67.5, 99.5, 666.5, 698.5, 1265.5, 1297.5, 1864.5, 1896.5].map((x) => agujero(x, 35, 8)),
    );
    expect(cara2(columna, 'separator-2')).toBeUndefined();
    expect(mecanizado(columna, 'separator-1').ops).toEqual([]);
    expect(cara2(columna, 'separator-1')).toBeUndefined();
  });

  it('una balda en el vano 2 va en la cara 2 del tabique (reflejada) y en el lateral D', () => {
    const base = bajo();
    const mod = normalizeFurnitureModule(
      {
        ...base,
        compartments: base.compartments.map((c) =>
          c.id === 'c2'
            ? {
                ...c,
                sections: [
                  { id: 's2a', height: 0.382 },
                  { id: 's2b', height: 0.382 },
                ],
              }
            : c,
        ),
      },
      CATALOG,
    );
    expect(mecanizado(mod, 'separator-1').ops).toEqual([]);
    expect(cara2(mod, 'separator-1')).toEqual({
      mirrored: true,
      ops: [soporte(396, 35, 8), soporte(396, 443, 8)],
    });
    expect(mecanizado(mod, 'panel-right').ops).toEqual(
      expect.arrayContaining([soporte(386, 35), soporte(386, 443)]),
    );
  });

  it.each([
    [
      'sin familia de correderas',
      (): FurnitureModule => ({
        ...muebleB(),
        hardwareConfig: { ...muebleB().hardwareConfig!, slideFamily: null },
      }),
    ],
    ['sin corredera que entre en el fondo', (): FurnitureModule => ({ ...muebleB(), depth: 0.3 })],
  ])('cajón %s: sin agujeros de corredera', (_caso, armar) => {
    const mod = normalizeFurnitureModule(armar(), CATALOG);
    for (const panelId of ['panel-left', 'panel-right']) {
      expect(mecanizado(mod, panelId).ops.filter((op) => 'd' in op)).toEqual([]);
    }
  });

  it('con hingeId null los laterales no tienen placas, pero sí los soportes', () => {
    const base = muebleA();
    const mod = normalizeFurnitureModule(
      { ...base, hardwareConfig: { ...base.hardwareConfig!, hingeId: null } },
      CATALOG,
    );
    expect(mecanizado(mod, 'panel-left').ops).toEqual([
      soporte(414, 35),
      soporte(414, 443),
      ranura(800),
    ]);
    expect(mecanizado(mod, 'panel-right').ops).toEqual([ranura(800)]);
  });

  it('omite los agujeros de placa que caen fuera del tabique (puerta de 102 mm al pie)', () => {
    const zonas: FrontZone[] = [
      { id: 'a', height: 0.105, kind: 'door', hinge: 'left' },
      { id: 'b', height: 0.695, kind: 'open' },
    ];
    const mod = normalizeFurnitureModule({ ...bajo(), fronts: { c2: zonas } }, CATALOG);
    expect(cara2(mod, 'separator-1')?.ops.sort((a, b) => b.x - a.x)).toEqual([
      agujero(739, 35, 8),
      agujero(720, 35, 8),
      agujero(688, 35, 8),
    ]);
    const todos = [
      ...mecanizado(mod, 'separator-1').ops,
      ...(cara2(mod, 'separator-1')?.ops ?? []),
    ];
    expect(todos.filter((op) => op.x < 0 || op.x > 764)).toEqual([]);
  });
});
