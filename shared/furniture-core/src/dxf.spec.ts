import { buildCutList, type CutPiece } from './cutList';
import {
  buildCutLayout,
  cutPieceRef,
  DEFAULT_CUT_LAYOUT_SETTINGS,
  type Sheet,
} from './cutLayout';
import { pieceToDxf, sheetToDxf } from './dxf';
import { pieceMachining, type PieceMachining } from './machining';
import { bajo, baldaDerecha, CATALOG, muebleA, muebleB } from './referenceCabinet.fixture';
import type { FurnitureModule } from './types';

// El paquete es UMD y exporta la clase como `module.exports`, aunque sus tipos declaren `default`.
const DxfParser = require('dxf-parser') as typeof import('dxf-parser').DxfParser;

type Point = [number, number];

type Entity = {
  type: string;
  layer: string;
  vertices: { x: number; y: number }[];
  shape?: boolean;
  center: { x: number; y: number };
  radius: number;
  startPoint: { x: number; y: number };
  textHeight: number;
  text: string;
};

function leer(texto: string) {
  const dxf = new DxfParser().parseSync(texto);
  if (!dxf) throw new Error('DXF ilegible');
  const entities = dxf.entities as unknown as Entity[];
  const de = (type: string, layer?: string) =>
    entities.filter((e) => e.type === type && (layer === undefined || e.layer === layer));
  const contornos = (layer: string): Point[][] =>
    de('POLYLINE', layer).map((e) => {
      expect(e.shape).toBe(true);
      return e.vertices.map((v): Point => [v.x, v.y]);
    });
  const circulos = () => de('CIRCLE').map((c) => [c.layer, c.center.x, c.center.y, c.radius]);
  const textos = () => de('TEXT').map((t) => [t.text, t.startPoint.x, t.startPoint.y]);
  return {
    header: dxf.header,
    capas: Object.keys(dxf.tables.layer.layers),
    entities,
    de,
    contornos,
    circulos,
    textos,
  };
}

const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

const mod = bajo();
const piezas = buildCutList(mod, CATALOG);

function pieza(panelId: string): CutPiece {
  const p = piezas.find((x) => x.panelId === panelId);
  if (!p) throw new Error(`falta la pieza ${panelId}`);
  return p;
}

const dxfDePieza = (panelId: string, code: string): string => {
  const p = pieza(panelId);
  return pieceToDxf(p, pieceMachining(mod, p, CATALOG), code);
};

const machiningByRef: Record<string, PieceMachining> = {};
for (const p of piezas) machiningByRef[cutPieceRef(p)] = pieceMachining(mod, p, CATALOG);

describe('pieceToDxf', () => {
  it('R12 en mm, con CRLF y solo ASCII', () => {
    const texto = dxfDePieza('front-c1-z0', '2-7');
    expect(texto.split('\r\n').join('')).not.toMatch(/[\r\n]/);
    expect(texto.endsWith('0\r\nEOF\r\n')).toBe(true);
    const { header } = leer(texto);
    expect(header.$ACADVER).toBe('AC1009');
    expect(header.$INSUNITS).toBe(4);
  });

  it('puerta izquierda: contorno, dos cazoletas y el rótulo en sus capas', () => {
    const d = leer(dxfDePieza('front-c1-z0', '2-7'));
    expect(d.capas).toEqual(['CONTORNO', 'TALADRO_D35_P13', 'TEXTO']);
    expect(d.entities).toHaveLength(4);
    expect(d.contornos('CONTORNO')).toEqual([rect(0, 0, 293, 793)]);
    expect(d.circulos()).toEqual([
      ['TALADRO_D35_P13', 273, 98, 17.5],
      ['TALADRO_D35_P13', 273, 695, 17.5],
    ]);
    expect(d.textos()).toEqual([['2-7 Puerta', 10, 10]]);
    expect(d.de('TEXT', 'TEXTO')[0].textHeight).toBe(10);
  });

  it.each([
    ['panel-left', 800, 'Lateral I', [714.5, 682.5, 117.5, 85.5]],
    ['panel-right', 800, 'Lateral D', [85.5, 117.5, 682.5, 714.5]],
    ['panel-top', 564, 'Tapa', []],
    ['panel-bottom', 564, 'Base', []],
  ])(
    '%s: ranura cerrada de y 480 a 483 en la capa RANURA_A3_P8, con las placas en los laterales',
    (panelId, largo, nombre, placas) => {
      const d = leer(dxfDePieza(panelId, '2-1'));
      const capasPlacas = placas.length ? ['TALADRO_D5_P12'] : [];
      expect(d.capas).toEqual(['CONTORNO', ...capasPlacas, 'RANURA_A3_P8', 'TEXTO']);
      expect(d.entities).toHaveLength(3 + placas.length);
      expect(d.contornos('CONTORNO')).toEqual([rect(0, 0, largo, 498)]);
      expect(d.contornos('RANURA_A3_P8')).toEqual([rect(0, 480, largo, 483)]);
      expect(d.circulos()).toEqual(placas.map((x) => ['TALADRO_D5_P12', x, 35, 2.5]));
      expect(d.textos()).toEqual([[`2-1 ${nombre}`, 10, 10]]);
    },
  );

  it('los números van a 0,1 mm con coma «p» en las capas y el rótulo sin tildes', () => {
    const p: CutPiece = { ...pieza('panel-back'), label: 'Frente de cajón' };
    const d = leer(
      pieceToDxf(
        p,
        {
          ref: cutPieceRef(p),
          mirrored: false,
          ops: [
            { kind: 'drill', x: 0.01234, y: 0.02, diameterM: 0.0025, depthM: 0.0125 },
            { kind: 'pocket', x: 0, y: 0.1, sizeX: 0.2, sizeY: 0.0025, depthM: 0.008 },
          ],
        },
        '1-1',
      ),
    );
    expect(d.capas).toEqual(['CONTORNO', 'TALADRO_D2p5_P12p5', 'RANURA_A2p5_P8', 'TEXTO']);
    expect(d.circulos()).toEqual([['TALADRO_D2p5_P12p5', 12.3, 20, 1.3]]);
    expect(d.textos()[0][0]).toBe('1-1 Frente de cajon');
  });
});

describe('pieceToDxf: perforaciones de herrajes (spec 008)', () => {
  function piezaDe(m: FurnitureModule, panelId: string) {
    const p = buildCutList(m, CATALOG).find((x) => x.panelId === panelId);
    if (!p) throw new Error(`falta la pieza ${panelId}`);
    return { p, machining: pieceMachining(m, p, CATALOG) };
  }

  it('mueble A: el lateral I trae las placas y los soportes de la balda', () => {
    const { p, machining } = piezaDe(muebleA(), 'panel-left');
    const d = leer(pieceToDxf(p, machining, '2-1'));
    expect(d.circulos()).toEqual([
      ...[714.5, 682.5, 117.5, 85.5].map((x) => ['TALADRO_D5_P12', x, 35, 2.5]),
      ['TALADRO_D5_P10', 414, 35, 2.5],
      ['TALADRO_D5_P10', 414, 443, 2.5],
    ]);
  });

  it.each([
    ['panel-right', [48.5, 270.5, 510.5]],
    ['panel-left', [671.5, 449.5, 209.5]],
  ])('mueble B, %s: nueve agujeros de corredera', (panelId, alturas) => {
    const { p, machining } = piezaDe(muebleB(), panelId);
    const d = leer(pieceToDxf(p, machining, '2-1'));
    expect(d.circulos()).toEqual(
      alturas.flatMap((x) => [35, 227, 451].map((y) => ['TALADRO_D5_P12', x, y, 2.5])),
    );
  });

  it('la cara 2 del tabique: mismo contorno, sus taladros y el rótulo con «cara 2»', () => {
    const { p, machining } = piezaDe(baldaDerecha(), 'separator-1');
    const cara1 = leer(pieceToDxf(p, machining, '2-3'));
    const cara2 = leer(pieceToDxf(p, machining, '2-3', 2));
    expect(cara1.circulos()).toEqual([]);
    expect(cara2.contornos('CONTORNO')).toEqual(cara1.contornos('CONTORNO'));
    expect(cara2.circulos()).toEqual([
      ['TALADRO_D5_P8', 396, 35, 2.5],
      ['TALADRO_D5_P8', 396, 443, 2.5],
    ]);
    expect(cara1.textos()).toEqual([[`2-3 ${p.label}`, 10, 10]]);
    expect(cara2.textos()).toEqual([[`2-3 ${p.label} cara 2`, 10, 10]]);
  });

  it('la placa solo lleva la cara 1', () => {
    const m = baldaDerecha();
    const layout = buildCutLayout([m], CATALOG, DEFAULT_CUT_LAYOUT_SETTINGS);
    const grupo = layout.groups.find((g) => g.materialId === 'mel')!;
    const byRef: Record<string, PieceMachining> = {};
    for (const p of buildCutList(m, CATALOG)) byRef[cutPieceRef(p)] = pieceMachining(m, p, CATALOG);
    expect(byRef['balda-derecha:separator-1'].face2).toBeDefined();
    for (const sheet of grupo.sheets) {
      expect(leer(sheetToDxf(sheet, byRef, {})).capas).not.toContain('TALADRO_D5_P8');
    }
  });
});

describe('sheetToDxf', () => {
  const layout = buildCutLayout([mod], CATALOG, DEFAULT_CUT_LAYOUT_SETTINGS);
  const grupo = layout.groups.find((g) => g.materialId === 'mel')!;
  const codes: Record<string, string> = {};
  for (const [ref, n] of Object.entries(grupo.pieceNumbers)) codes[ref] = `2-${n}`;

  it('placa 1 de la melamina: la puerta izquierda y la ranura del lateral rotado', () => {
    const sheet = grupo.sheets[0];
    const colocacion = (panelId: string) =>
      sheet.placements.find((p) => p.ref === `bajo:${panelId}`)!;
    expect(colocacion('front-c1-z0')).toMatchObject({ x: 0.512, y: 0.01, rotated: false });
    expect(colocacion('panel-left')).toMatchObject({ x: 0.01, y: 0.01, rotated: true });

    const d = leer(sheetToDxf(sheet, machiningByRef, codes));
    expect(d.header.$ACADVER).toBe('AC1009');
    expect(d.header.$INSUNITS).toBe(4);
    // La tabla lista las capas usadas; su orden no importa.
    expect([...d.capas].sort()).toEqual([
      'CONTORNO',
      'PLACA',
      'RANURA_A3_P8',
      'TALADRO_D35_P13',
      'TALADRO_D5_P12',
      'TEXTO',
    ]);
    expect(d.contornos('PLACA')).toEqual([rect(0, 0, 2750, 1830)]);
    expect(d.contornos('CONTORNO')).toHaveLength(7);
    expect(d.contornos('RANURA_A3_P8')).toHaveLength(4);
    // 4 cazoletas y 4 agujeros de placa en cada lateral.
    expect(d.de('CIRCLE')).toHaveLength(12);
    expect(d.de('TEXT')).toHaveLength(7);
    expect(d.entities).toHaveLength(1 + 7 + 4 + 12 + 7);

    expect(d.circulos()).toEqual(
      expect.arrayContaining([
        ['TALADRO_D35_P13', 785, 108, 17.5],
        ['TALADRO_D35_P13', 785, 705, 17.5],
      ]),
    );
    // Lateral izquierdo rotado: 498 × 800 en la placa, ranura vertical de x 25 a 28.
    expect(d.contornos('CONTORNO')).toContainEqual(rect(10, 10, 508, 810));
    expect(d.contornos('RANURA_A3_P8')).toContainEqual([
      [28, 10],
      [28, 810],
      [25, 810],
      [25, 10],
    ]);
    expect(d.textos()).toContainEqual(['2-7', 522, 20]);
    expect(d.textos()).toContainEqual([codes['bajo:panel-left'], 20, 20]);
  });

  it('sheetToDxf de un retazo: PLACA con la medida del retazo', () => {
    const conRetazo = buildCutLayout([mod], CATALOG, DEFAULT_CUT_LAYOUT_SETTINGS, undefined, {
      mel: { sheets: 0, offcuts: [{ id: 'r1', lengthM: 0.9, widthM: 0.6, qty: 1 }] },
    });
    const g = conRetazo.groups.find((x) => x.materialId === 'mel')!;
    const retazo = g.sheets.find((s) => s.source.kind === 'offcut')!;
    const d = leer(sheetToDxf(retazo,machiningByRef, codes));
    expect(d.contornos('PLACA')).toEqual([rect(0, 0, 900, 600)]);
    expect(d.contornos('CONTORNO')).toHaveLength(retazo.placements.length);
  });

  it('una pieza rotada gira sus taladros +90° y la placa no se refleja', () => {
    const sheet: Sheet = {
      index: 1,
      board: grupo.sheet,
      source: { kind: 'new' },
      placements: [
        {
          ref: 'bajo:front-c1-z0',
          x: 0.1,
          y: 0.2,
          sizeX: 0.793,
          sizeY: 0.293,
          rotated: true,
        },
      ],
      usedAreaM2: 0.793 * 0.293,
      remnants: [],
    };
    const d = leer(sheetToDxf(sheet,machiningByRef, codes));
    // (273; 98) → (100 + 793 − 98; 200 + 273).
    expect(d.circulos()).toEqual([
      ['TALADRO_D35_P13', 795, 473, 17.5],
      ['TALADRO_D35_P13', 198, 473, 17.5],
    ]);
  });
});
