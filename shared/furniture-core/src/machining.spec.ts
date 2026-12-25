import { buildCutList } from './cutList';
import { pieceMachining, type MachiningOp } from './machining';
import { bajo, CATALOG } from './referenceCabinet.fixture';
import { normalizeFurnitureModule } from './structure';
import type { FrontZone, FurnitureCatalog, FurnitureModule } from './types';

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
    ['panel-left', 800, true],
    ['panel-right', 800, false],
    ['panel-top', 564, true],
    ['panel-bottom', 564, false],
  ])('%s: ranura de y 480 a 483 en todo el largo (%i mm)', (panelId, largo, mirrored) => {
    const m = mecanizado(bajo(), panelId);
    expect(m.mirrored).toBe(mirrored);
    expect(m.ops).toEqual([{ x: 0, y: 480, sizeX: largo, sizeY: 3, depth: 8 }]);
  });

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
      expect(mecanizado(mod, panelId).ops).toEqual([]);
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
