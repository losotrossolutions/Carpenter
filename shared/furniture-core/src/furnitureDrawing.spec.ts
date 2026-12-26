import { DOMParser } from '@xmldom/xmldom';
import {
  DRAWING_BOX_MM,
  furnitureDrawings,
  furnitureElevationSvg,
  furnitureIsometricSvg,
  isometricPaintOrder,
  isQuoteDrawingsSetting,
  MIN_DRAWING_TEXT_MM,
  QUOTE_DRAWINGS_SETTINGS,
} from './furnitureDrawing';
import { buildFurniturePanels } from './geometry';
import { bajo, CATALOG, muebleA, muebleB } from './referenceCabinet.fixture';
import { normalizeFurnitureModule } from './structure';
import type { FurnitureCatalog, FurnitureModule } from './types';

type Attrs = Record<string, string>;

function parse(svg: string) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const all = (tag: string) => Array.from(doc.getElementsByTagName(tag));
  const attrs = (tag: string): Attrs[] =>
    all(tag).map((el) =>
      Object.fromEntries(Array.from(el.attributes).map((a) => [a.name, a.value])),
    );
  return {
    root: doc.documentElement!,
    texts: all('text').map((t) => t.textContent ?? ''),
    rects: attrs('rect'),
    dashed: attrs('line').filter((l) => l['stroke-dasharray']),
  };
}

const elevation = (mod: FurnitureModule, catalog: FurnitureCatalog = CATALOG) =>
  parse(furnitureElevationSvg(mod, catalog));

/** El fondo es el hueco interior: a `t` del contorno por los cuatro lados. */
const isBackground = (r: Attrs, rects: Attrs[]) => {
  const outline = rects.find((o) => o.fill === 'none')!;
  return (
    r.x === r.y &&
    Number(r.width) === Number(outline.width) - 2 * Number(r.x) &&
    Number(r.height) === Number(outline.height) - 2 * Number(r.y)
  );
};

/** Rects con relleno, sin el fondo de la trasera. */
const filled = (rects: Attrs[]) =>
  rects.filter((r) => r.fill !== 'none' && !isBackground(r, rects));

/** Catálogo de referencia con color en la melamina. */
function withColor(color: string): FurnitureCatalog {
  return {
    ...CATALOG,
    boards: CATALOG.boards.map((b) => (b.id === 'mel' ? { ...b, color } : b)),
  };
}

describe('furnitureElevationSvg (vista de frente)', () => {
  it('acota el mueble de referencia y dibuja contorno, dos frentes y cuatro líneas de apertura', () => {
    const { root, texts, rects, dashed } = elevation(bajo());
    expect(root.tagName).toBe('svg');
    expect(root.getAttribute('viewBox')).toBeTruthy();
    expect(root.getAttribute('width')).toBeFalsy();
    expect(root.getAttribute('height')).toBeFalsy();
    expect([...texts].sort()).toEqual(['300', '300', '600', '800', 'Prof. 500']);
    expect(rects.filter((r) => r.fill === 'none')).toEqual([
      expect.objectContaining({ x: '0', y: '0', width: '600', height: '800' }),
    ]);
    expect(filled(rects)).toHaveLength(2);
    expect(dashed).toHaveLength(4);
  });

  it('los vértices de cada puerta están en el canto de sus bisagras', () => {
    const { rects, dashed } = elevation(bajo());
    const [left, right] = filled(rects).sort((a, b) => Number(a.x) - Number(b.x));
    const x0 = Number(left.x);
    const x1 = x0 + Number(left.width);
    const mid = Number(left.y) + Number(left.height) / 2;
    const ofLeft = dashed.filter((l) => Number(l.x1) <= 300 && Number(l.x2) <= 300);
    expect(ofLeft).toHaveLength(2);
    for (const l of ofLeft) {
      expect(Number(l.x1)).toBeCloseTo(x1, 1);
      expect(Number(l.x2)).toBeCloseTo(x0, 1);
      expect(Number(l.y2)).toBeCloseTo(mid, 1);
    }
    const rx1 = Number(right.x) + Number(right.width);
    const ofRight = dashed.filter((l) => !ofLeft.includes(l));
    for (const l of ofRight) {
      expect(Number(l.x1)).toBeCloseTo(Number(right.x), 1);
      expect(Number(l.x2)).toBeCloseTo(rx1, 1);
    }
  });

  it('una puerta doble lleva las líneas de cada hoja', () => {
    const mod = bajo();
    mod.fronts = { c1: [{ id: 'z', kind: 'door', hinge: 'double', height: 0.8 }] };
    const { rects, dashed } = elevation(mod);
    expect(dashed).toHaveLength(4);
    // Además de las dos hojas se ve el tabique, que tiene abierto el otro lado.
    expect(filled(rects).filter((r) => Number(r.width) > 100)).toHaveLength(2);
  });

  it('un mueble de un solo vano no tiene cadena de anchos de vano', () => {
    const mod = bajo();
    mod.compartments = [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.8 }] }];
    mod.fronts = {};
    expect([...elevation(mod).texts].sort()).toEqual(['600', '800', 'Prof. 500']);
  });

  it('en un vano abierto se ve la balda y detrás de una puerta no', () => {
    const shelves = (mod: FurnitureModule) =>
      filled(elevation(mod).rects).filter((r) => r.height === '18');

    expect(shelves(muebleA())).toEqual([]);

    const open = muebleA();
    open.fronts = { c2: open.fronts!.c2 };
    expect(shelves(open)).toEqual([
      expect.objectContaining({ y: '391', width: '272', height: '18' }),
    ]);
  });

  it('sin frentes se ve el tabique; entre dos puertas no', () => {
    const dividers = (mod: FurnitureModule) =>
      filled(elevation(mod).rects).filter((r) => r.width === '18');

    expect(dividers(bajo())).toEqual([]);

    const open = bajo();
    open.fronts = {};
    expect(dividers(open)).toEqual([
      expect.objectContaining({ x: '291', y: '18', height: '764' }),
    ]);
  });

  it('el color de los frentes es el de su material', () => {
    const fills = filled(elevation(bajo(), withColor('#AbC123')).rects).map((r) => r.fill);
    expect(fills).toEqual(['#AbC123', '#AbC123']);
  });

  it('sin color usa el de tintForRole', () => {
    const fills = filled(elevation(bajo()).rects).map((r) => r.fill);
    expect(fills).toEqual(['#8b7355', '#8b7355']);
  });

  it('la vista de frente pinta el hueco con el color de la trasera', () => {
    const background = (mod: FurnitureModule, catalog: FurnitureCatalog = CATALOG) => {
      const { rects } = elevation(mod, catalog);
      return rects.filter((r) => r.fill !== 'none' && isBackground(r, rects));
    };
    const hole = { x: '18', y: '18', width: '564', height: '764' };
    const catalog: FurnitureCatalog = {
      ...CATALOG,
      boards: CATALOG.boards.map((b) => (b.id === 'hdf' ? { ...b, color: '#123456' } : b)),
    };
    expect(background(bajo(), catalog)).toEqual([{ ...hole, fill: '#123456' }]);
    expect(background(bajo())).toEqual([{ ...hole, fill: '#4a4540' }]);

    // Se pinta antes que el resto: queda detrás de baldas, tabiques y frentes.
    const open = muebleA();
    open.fronts = {};
    expect(elevation(open, catalog).rects[1].fill).toBe('#123456');

    const mod = bajo();
    mod.construction = { ...mod.construction!, back: { ...mod.construction!.back, type: 'none' } };
    mod.hasBackPanel = false;
    expect(background(mod, catalog)).toEqual([]);
  });

  /** Tamaño (mm) del texto con el dibujo ajustado a la caja del presupuesto. */
  const printedText = (svg: string) => {
    const [, , w, h] = /viewBox="([^"]*)"/.exec(svg)![1].split(' ').map(Number);
    const font = Number(/font-size="([^"]*)"/.exec(svg)![1]);
    return font * Math.min(DRAWING_BOX_MM.width / w, DRAWING_BOX_MM.height / h);
  };
  /** Mueble de `count` vanos iguales, sin frentes. */
  const conVanos = (width: number, height: number, count: number): FurnitureModule => ({
    ...bajo(),
    width,
    height,
    fronts: {},
    compartments: Array.from({ length: count }, (_, i) => ({
      id: `c${i + 1}`,
      width: width / count,
      sections: [{ id: `s${i + 1}`, height }],
    })),
  });

  it.each([
    ['de referencia', 0.6, 0.8, 2],
    ['muy ancho', 3.6, 0.8, 4],
    ['muy ancho y bajo', 2.4, 0.4, 8],
    ['muy alto', 0.4, 2.4, 1],
  ])('impreso, el texto de un mueble %s no baja de 2 mm', (_, width, height, count) => {
    const svg = furnitureElevationSvg(conVanos(width, height, count), CATALOG);
    expect(printedText(svg)).toBeGreaterThan(MIN_DRAWING_TEXT_MM - 0.01);
  });

  it('en un mueble muy ancho las cotas dicen las mismas medidas', () => {
    const { texts } = elevation(conVanos(3.6, 0.8, 4));
    expect([...texts].sort()).toEqual(['3600', '800', '900', '900', '900', '900', 'Prof. 500']);
  });

  it('si la medida no entra en el vano, las alterna en dos filas dentro del dibujo', () => {
    const rows = (mod: FurnitureModule) => {
      const svg = furnitureElevationSvg(mod, CATALOG);
      const top = Number(/viewBox="\S+ (\S+)/.exec(svg)![1]);
      const width = String(Math.round(mod.compartments[0].width * 1000));
      const ys = [...svg.matchAll(/<text x="\S+" y="(\S+)"[^>]*>(\d+)</g)]
        .filter(([, , text]) => text === width)
        .map(([, y]) => Number(y));
      const font = Number(/font-size="([^"]*)"/.exec(svg)![1]);
      expect(Math.min(...ys) - font).toBeGreaterThan(top);
      return new Set(ys).size;
    };
    expect(rows(conVanos(2.4, 0.8, 8))).toBe(2);
    expect(rows(conVanos(2.4, 0.8, 4))).toBe(1);
  });

  it('un color que no es hex no llega al SVG', () => {
    const mod = bajo();
    mod.frameColor = '"><script>';
    const svg = furnitureElevationSvg(mod, withColor('url(#x)'));
    expect(svg).not.toContain('script');
    expect(svg).not.toContain('url(');
    for (const r of filled(parse(svg).rects)) expect(r.fill).toMatch(/^#[0-9a-f]{3,6}$/i);
  });

  it('no lleva texto del usuario ni ids', () => {
    const mod = bajo();
    mod.name = 'Mueble <&"\'';
    const catalog: FurnitureCatalog = {
      ...CATALOG,
      boards: CATALOG.boards.map((b) => ({ ...b, name: 'Material <&"\'' })),
    };
    const svg = furnitureElevationSvg(mod, catalog);
    expect(svg).not.toContain('Mueble');
    expect(svg).not.toContain('Material');
    expect(svg).not.toMatch(/\s(id|class)=|<title/);
  });
});

/** Cada `<g>` de pieza de la isométrica, con sus polígonos. */
function pieces(svg: string) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  return Array.from(doc.getElementsByTagName('g'))
    .map((g) =>
      Array.from(g.getElementsByTagName('polygon'))
        .filter((p) => p.parentNode === g)
        .map((p) => ({
          fill: p.getAttribute('fill')!,
          points: p
            .getAttribute('points')!
            .split(' ')
            .map((pair) => pair.split(',').map(Number)),
        })),
    )
    .filter((polygons) => polygons.length > 0);
}

/** Mueble de 40 piezas: cuatro vanos con puerta y siete baldas cada uno. */
function grande(): FurnitureModule {
  const compartments = [1, 2, 3, 4].map((c) => ({
    id: `c${c}`,
    width: 0.6,
    sections: Array.from({ length: 8 }, (_, s) => ({ id: `s${c}-${s}`, height: 0.2955 })),
  }));
  return normalizeFurnitureModule(
    {
      ...bajo(),
      width: 2.4,
      height: 2.4,
      compartments,
      fronts: Object.fromEntries(
        compartments.map((c) => [
          c.id,
          [{ id: `z-${c.id}`, kind: 'door' as const, hinge: 'left' as const, height: 2.4 }],
        ]),
      ),
    },
    CATALOG,
  );
}

const drawnPanels = (mod: FurnitureModule) =>
  buildFurniturePanels(mod, CATALOG).filter((p) => p.role !== 'compartmentHit');

describe('furnitureIsometricSvg (vista isométrica)', () => {
  const ORDER = [
    'panel-left',
    'panel-bottom',
    'panel-back',
    'separator-1',
    'panel-top',
    'front-c1-z0',
    'panel-right',
    'front-c2-z0',
  ];

  it('pinta el mueble de referencia de atrás hacia adelante', () => {
    const order = isometricPaintOrder(bajo(), CATALOG).map((p) => p.id);
    expect(order).toEqual(ORDER);
    for (const door of ['front-c1-z0', 'front-c2-z0']) {
      for (const behind of ['separator-1', 'panel-bottom', 'panel-top']) {
        expect(order.indexOf(door)).toBeGreaterThan(order.indexOf(behind));
      }
    }
  });

  it('en una cajonera los frentes se pintan después del lateral derecho y de la tapa', () => {
    const order = isometricPaintOrder(muebleB(), CATALOG).map((p) => p.id);
    const at = (id: string) => order.indexOf(id);
    expect(at('front-c1-z0')).toBeGreaterThan(at('panel-right'));
    expect(at('panel-right')).toBeGreaterThan(at('panel-top'));
    for (const front of ['front-c1-z0', 'front-c1-z1', 'front-c1-z2']) {
      for (const behind of ['panel-left', 'panel-bottom', 'panel-back']) {
        expect(at(front)).toBeGreaterThan(at(behind));
      }
    }
  });

  it('en vanos abiertos el tabique se pinta antes que las baldas que tiene delante', () => {
    const mod = bajo();
    mod.fronts = {};
    mod.compartments = mod.compartments.map((c) => ({
      ...c,
      sections: [1, 2, 3].map((s) => ({ id: `${c.id}-s${s}`, height: 0.8 / 3 })),
    }));
    const order = isometricPaintOrder(mod, CATALOG).map((p) => p.id);
    const shelves = order.filter((id) => id.startsWith('shelf-') && id.endsWith('-c2'));
    expect(shelves).toHaveLength(2);
    for (const shelf of shelves) {
      expect(order.indexOf(shelf)).toBeGreaterThan(order.indexOf('separator-1'));
    }
  });

  it('dibuja 24 polígonos, tres caras por pieza y en el orden de pintado', () => {
    const mod = bajo();
    const svg = furnitureIsometricSvg(mod, CATALOG);
    const root = parse(svg).root;
    expect(root.tagName).toBe('svg');
    expect(root.getAttribute('viewBox')).toBeTruthy();
    expect(root.getAttribute('width')).toBeFalsy();
    expect(root.getAttribute('height')).toBeFalsy();
    expect(parse(svg).texts).toEqual([]);

    const drawn = pieces(svg);
    expect(drawn).toHaveLength(8);
    expect(drawn.flat()).toHaveLength(24);
    isometricPaintOrder(mod, CATALOG).forEach((panel, i) => {
      const [x, y, z] = panel.position.map((v) => v * 1000);
      const [w, h, d] = panel.size.map((v) => v * 1000);
      const us = drawn[i].flatMap((f) => f.points.map((p) => p[0]));
      const vs = drawn[i].flatMap((f) => f.points.map((p) => p[1]));
      const cos = Math.cos(Math.PI / 6);
      expect(Math.min(...us)).toBeCloseTo((x - w / 2 - (z + d / 2)) * cos, 0);
      expect(Math.max(...us)).toBeCloseTo((x + w / 2 - (z - d / 2)) * cos, 0);
      expect(Math.max(...vs)).toBeCloseTo(-(y - h / 2) + (x + w / 2 + z + d / 2) / 2, 0);
    });
  });

  it('cada pieza lleva tres tonos: arriba más claro, frente el color y lateral más oscuro', () => {
    const light = (hex: string) =>
      [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0);
    const catalog = { ...CATALOG, boards: CATALOG.boards.map((b) => ({ ...b, color: '#888' })) };
    for (const [top, front, side] of pieces(furnitureIsometricSvg(bajo(), catalog))) {
      expect(front.fill).toBe('#888');
      expect(light(top.fill)).toBeGreaterThan(light('#888888'));
      expect(light(side.fill)).toBeLessThan(light('#888888'));
    }
  });

  it('una cajonera no dibuja las piezas de las cajas', () => {
    const mod = muebleB();
    const boxRoles = ['drawerSide', 'drawerBox', 'drawerBottom'];
    const all = drawnPanels(mod);
    const visible = all.filter((p) => !boxRoles.includes(p.role));
    expect(all.length).toBeGreaterThan(visible.length);
    const order = isometricPaintOrder(mod, CATALOG);
    expect(order.map((p) => p.id).sort()).toEqual(visible.map((p) => p.id).sort());
    expect(pieces(furnitureIsometricSvg(mod, CATALOG)).flat()).toHaveLength(visible.length * 3);
  });
});

describe('dibujos del presupuesto', () => {
  it('ningún SVG lleva nombres ni colores que no sean hex', () => {
    const evil = 'Secreto <&"\'';
    const mod = bajo();
    mod.name = evil;
    mod.frameColor = evil;
    const catalog: FurnitureCatalog = {
      boards: CATALOG.boards.map((b) => ({ ...b, name: evil, color: evil })),
      edges: CATALOG.edges.map((e) => ({ ...e, name: evil })),
      hardware: CATALOG.hardware.map((h) => ({ ...h, name: evil })),
    };
    const drawings = furnitureDrawings(mod, catalog, 'both')!;
    for (const svg of [drawings.elevation, drawings.isometric!]) {
      expect(svg).not.toContain('Secreto');
      expect(svg).not.toContain('&');
      expect(svg).not.toContain("'");
      expect(svg).not.toMatch(/\s(id|class)=|<title/);
    }
  });

  it('un mueble de 40 piezas pesa menos de 30 KB por dibujo', () => {
    const closed = grande();
    expect(drawnPanels(closed)).toHaveLength(40);
    const open = { ...closed, fronts: {} };
    for (const mod of [closed, open]) {
      const drawings = furnitureDrawings(mod, CATALOG, 'both')!;
      expect(Buffer.byteLength(drawings.elevation)).toBeLessThan(30 * 1024);
      expect(Buffer.byteLength(drawings.isometric!)).toBeLessThan(30 * 1024);
    }
  });

  it('furnitureDrawings devuelve lo que pide el ajuste', () => {
    const mod = bajo();
    expect(furnitureDrawings(mod, CATALOG, 'none')).toBeUndefined();
    expect(furnitureDrawings(mod, CATALOG, 'elevation')).toStrictEqual({
      elevation: furnitureElevationSvg(mod, CATALOG),
    });
    expect(furnitureDrawings(mod, CATALOG, 'both')).toStrictEqual({
      elevation: furnitureElevationSvg(mod, CATALOG),
      isometric: furnitureIsometricSvg(mod, CATALOG),
    });
  });

  it('solo reconoce los tres valores del ajuste', () => {
    expect(QUOTE_DRAWINGS_SETTINGS).toEqual(['none', 'elevation', 'both']);
    expect(QUOTE_DRAWINGS_SETTINGS.every(isQuoteDrawingsSetting)).toBe(true);
    for (const value of ['todo', '', null, undefined, 1]) {
      expect(isQuoteDrawingsSetting(value)).toBe(false);
    }
  });
});
