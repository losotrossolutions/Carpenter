/**
 * Dibujos SVG del mueble para el presupuesto (spec 009). El SVG no lleva ningún texto del usuario
 * ni ids: solo geometría, colores hex, medidas en mm enteros y «Prof.».
 */

import { resolveConstruction } from './construction';
import { doorHingeSide } from './fronts';
import { buildFurniturePanels, type PanelSpec } from './geometry';
import { resolveBoardMaterialId, tintForRole } from './materials';
import type { FurnitureCatalog, FurnitureModule } from './types';

export type FurnitureDrawings = {
  /** Vista de frente acotada. */
  elevation: string;
  /** Vista isométrica; ausente si el ajuste es 'elevation'. */
  isometric?: string;
};

export const QUOTE_DRAWINGS_SETTINGS = ['none', 'elevation', 'both'] as const;

export type QuoteDrawingsSetting = (typeof QUOTE_DRAWINGS_SETTINGS)[number];

export function isQuoteDrawingsSetting(value: unknown): value is QuoteDrawingsSetting {
  return (QUOTE_DRAWINGS_SETTINGS as readonly unknown[]).includes(value);
}

/** Caja (mm) en la que el presupuesto muestra e imprime cada dibujo. */
export const DRAWING_BOX_MM = { width: 45, height: 40 } as const;

/** Tamaño mínimo (mm) del texto de las cotas una vez impreso en `DRAWING_BOX_MM`. */
export const MIN_DRAWING_TEXT_MM = 2;

/** Márgenes de la vista de frente, en alturas de texto; `stagger`, si los vanos van en dos filas. */
const MARGIN_EM = { x: 10, y: 6, stagger: 1.2 } as const;
/** Ancho aproximado de un dígito, en alturas de texto. */
const DIGIT_EM = 0.6;

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const FALLBACK_COLOR = '#999999';
const LINE_COLOR = '#222222';
const EPS = 1e-6;

/**
 * Color de relleno de una pieza: el de su material, si no el de `tintForRole` y si no un gris. Solo
 * pasan colores hex, porque el del material y `frameColor` son texto del usuario.
 */
function panelColor(mod: FurnitureModule, panel: PanelSpec, catalog: FurnitureCatalog): string {
  const id = resolveBoardMaterialId(mod, panel, catalog);
  const candidates = [
    catalog.boards.find((m) => m.id === id)?.color,
    tintForRole(panel.role, mod.frameColor),
  ];
  return candidates.find((c) => c !== undefined && HEX_COLOR.test(c)) ?? FALLBACK_COLOR;
}

/** Número del SVG: redondeado a 0,1 y sin ceros de más. */
function num(v: number): string {
  return String(Math.round(v * 10) / 10);
}

type Attrs = Record<string, string | number>;

function tag(name: string, attrs: Attrs, content?: string): string {
  const list = Object.entries(attrs)
    .map(([k, v]) => ` ${k}="${typeof v === 'number' ? num(v) : v}"`)
    .join('');
  return content === undefined ? `<${name}${list}/>` : `<${name}${list}>${content}</${name}>`;
}

type Box = { x: [number, number]; y: [number, number] };

function panelBox(p: PanelSpec, grow = 0): Box {
  const [x, y] = p.position;
  const w = p.size[0] / 2 + grow;
  const h = p.size[1] / 2 + grow;
  return { x: [x - w, x + w], y: [y - h, y + h] };
}

/** True si la unión de los intervalos cubre `[from, to]`. */
function covers(intervals: [number, number][], from: number, to: number): boolean {
  let reached = from;
  for (const [a, b] of [...intervals].sort((p, q) => p[0] - q[0])) {
    if (a > reached + EPS) break;
    reached = Math.max(reached, b);
  }
  return reached >= to - EPS;
}

/**
 * Tramos a la vista de una pieza a lo largo de `axis`: se quitan aquellos en los que las zonas de
 * frente la tapan de lado a lado.
 */
function visibleParts(piece: Box, fronts: readonly Box[], axis: 'x' | 'y'): Box[] {
  const cross = axis === 'x' ? 'y' : 'x';
  const [start, end] = piece[axis];
  const cuts = [start, end, ...fronts.flatMap((f) => f[axis])]
    .filter((v) => v >= start && v <= end)
    .sort((a, b) => a - b);
  const visible: [number, number][] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]];
    if (b - a <= EPS) continue;
    const mid = (a + b) / 2;
    const over = fronts.filter((f) => f[axis][0] < mid && f[axis][1] > mid).map((f) => f[cross]);
    if (covers(over, piece[cross][0], piece[cross][1])) continue;
    const last = visible[visible.length - 1];
    if (last && a - last[1] <= EPS) last[1] = b;
    else visible.push([a, b]);
  }
  return visible.map((range) => ({ ...piece, [axis]: range }));
}

/**
 * Tamaño del texto de la vista de frente, en mm del mueble: 1/25 de su lado mayor o más, para que
 * impreso en `DRAWING_BOX_MM` no baje de `MIN_DRAWING_TEXT_MM`. Los márgenes crecen con el texto,
 * así que sale de despejarlo de `texto × escala = mínimo`. Si la medida de algún vano no entra en
 * su ancho, los anchos de vano se escriben alternados en dos filas.
 */
function elevationText(mod: FurnitureModule): { font: number; stagger: boolean } {
  const W = mod.width * 1000;
  const H = mod.height * 1000;
  const min = MIN_DRAWING_TEXT_MM;
  const fontFor = (marginY: number): number =>
    Math.max(
      Math.max(W, H) / 25,
      (min * W) / (DRAWING_BOX_MM.width - min * MARGIN_EM.x),
      (min * H) / (DRAWING_BOX_MM.height - min * marginY),
    );
  const font = fontFor(MARGIN_EM.y);
  const stagger =
    mod.compartments.length > 1 &&
    mod.compartments.some(({ width }) => {
      const mm = width * 1000;
      return (String(Math.round(mm)).length + 0.5) * DIGIT_EM * font > mm;
    });
  return stagger ? { font: fontFor(MARGIN_EM.y + MARGIN_EM.stagger), stagger } : { font, stagger };
}

/** SVG de la vista de frente acotada, en mm (viewBox), sin width ni height. */
export function furnitureElevationSvg(mod: FurnitureModule, catalog: FurnitureCatalog): string {
  const panels = buildFurniturePanels(mod, catalog);
  const fronts = panels.filter((p) => p.role === 'door' || p.role === 'drawerFront');
  const W = mod.width * 1000;
  const H = mod.height * 1000;
  const { font, stagger } = elevationText(mod);
  const toX = (x: number): number => (x + mod.width / 2) * 1000;
  const toY = (y: number): number => (mod.height - y) * 1000;
  const rect = (box: Box, fill: string): string =>
    tag('rect', {
      x: toX(box.x[0]),
      y: toY(box.y[1]),
      width: (box.x[1] - box.x[0]) * 1000,
      height: (box.y[1] - box.y[0]) * 1000,
      fill,
    });
  const line = (x1: number, y1: number, x2: number, y2: number, extra: Attrs = {}): string =>
    tag('line', { x1, y1, x2, y2, ...extra });

  const shapes = [tag('rect', { x: 0, y: 0, width: W, height: H, fill: 'none' })];

  // Fondo del hueco interior con el color de la trasera; va primero, detrás de todo lo demás.
  const back = panels.find((p) => p.role === 'back');
  if (back) {
    const t = mod.thickness;
    const hole: Box = { x: [-mod.width / 2 + t, mod.width / 2 - t], y: [t, mod.height - t] };
    shapes.push(rect(hole, panelColor(mod, back, catalog)));
  }

  // Zonas de frente (cada frente más su media luz): detrás de ellas no se ve nada.
  const half = resolveConstruction(mod).fronts.gap / 2;
  const hidden = fronts.map((p) => panelBox(p, half));
  for (const p of panels) {
    if (p.role !== 'shelf' && p.role !== 'divider') continue;
    const color = panelColor(mod, p, catalog);
    const axis = p.role === 'shelf' ? 'x' : 'y';
    for (const part of visibleParts(panelBox(p), hidden, axis)) shapes.push(rect(part, color));
  }

  for (const p of fronts) {
    const box = panelBox(p);
    shapes.push(rect(box, panelColor(mod, p, catalog)));
    if (p.role !== 'door') continue;
    // El vértice de las líneas de apertura señala las bisagras.
    const left = doorHingeSide(mod, p.id) === 'left';
    const hinge = toX(left ? box.x[0] : box.x[1]);
    const opening = toX(left ? box.x[1] : box.x[0]);
    const mid = toY(p.position[1]);
    const dash = { 'stroke-dasharray': `${num(font / 2)} ${num(font / 3)}` };
    for (const y of box.y) shapes.push(line(opening, toY(y), hinge, mid, dash));
  }

  const texts: string[] = [];
  const label = (x: number, y: number, value: string, extra: Attrs = {}): void => {
    texts.push(tag('text', { x, y, 'text-anchor': 'middle', ...extra }, value));
  };
  const tick = font / 3;
  /** Cota horizontal entre `from` y `to` a la altura `y`, con la medida encima o debajo. */
  const hDim = (from: number, to: number, y: number, textY: number, value: number): void => {
    shapes.push(
      line(from, y, to, y),
      line(from, y - tick, from, y + tick),
      line(to, y - tick, to, y + tick),
    );
    label((from + to) / 2, textY, String(Math.round(value)));
  };

  // Ancho total abajo.
  hDim(0, W, H + font * 1.2, H + font * 2.4, W);
  // Alto total a la izquierda.
  const dimX = -font * 1.2;
  shapes.push(
    line(dimX, 0, dimX, H),
    line(dimX - tick, 0, dimX + tick, 0),
    line(dimX - tick, H, dimX + tick, H),
  );
  const textX = -font * 1.7;
  label(textX, H / 2, String(Math.round(H)), {
    transform: `rotate(-90 ${num(textX)} ${num(H / 2)})`,
  });
  // Cadena de anchos de vano arriba, sobre la grilla.
  if (mod.compartments.length > 1) {
    let from = 0;
    mod.compartments.forEach((c, i) => {
      const to = from + c.width * 1000;
      const row = stagger && i % 2 === 1 ? MARGIN_EM.stagger : 0;
      hDim(from, to, -font * 1.2, -font * (1.7 + row), c.width * 1000);
      from = to;
    });
  }
  label(W + font * 0.6, H / 2, `Prof. ${Math.round(mod.depth * 1000)}`, {
    'text-anchor': 'start',
  });

  const extraY = stagger ? font * MARGIN_EM.stagger : 0;
  const viewBox = [
    -font * 3,
    -font * 3 - extraY,
    W + font * MARGIN_EM.x,
    H + font * MARGIN_EM.y + extraY,
  ]
    .map(num)
    .join(' ');
  return tag(
    'svg',
    { xmlns: 'http://www.w3.org/2000/svg', viewBox },
    tag('g', { stroke: LINE_COLOR, 'stroke-width': font / 12 }, shapes.join('')) +
      tag(
        'g',
        { fill: LINE_COLOR, 'font-family': 'sans-serif', 'font-size': font },
        texts.join(''),
      ),
  );
}

const AXES = [0, 1, 2] as const;
const COS_30 = Math.cos(Math.PI / 6);
const SIN_30 = 0.5;

/** Cuánto está `b` más allá de `a` en el eje que mejor los separa. */
function separation(a: PanelSpec, b: PanelSpec): number {
  return Math.max(
    ...AXES.map(
      (i) => b.position[i] - b.size[i] / 2 - (a.position[i] + a.size[i] / 2),
    ),
  );
}

const centerSum = (p: PanelSpec): number => p.position[0] + p.position[1] + p.position[2];

/** Pares de ejes cuyas diferencias (y−z, x−z, x−y) delimitan la silueta de una caja en pantalla. */
const SCREEN_AXES = [
  [1, 2],
  [0, 2],
  [0, 1],
] as const;

/** True si las siluetas de dos cajas se pisan en la isométrica; tocarse no cuenta. */
function overlapsOnScreen(a: PanelSpec, b: PanelSpec): boolean {
  return SCREEN_AXES.every(([i, j]) => {
    const gap = a.position[i] - a.position[j] - (b.position[i] - b.position[j]);
    const reach = (a.size[i] + a.size[j] + b.size[i] + b.size[j]) / 2;
    return Math.abs(gap) < reach - EPS;
  });
}

/**
 * Piezas de la isométrica en orden de pintado (de atrás hacia adelante): `a` va antes que `b` si se
 * pisan en pantalla y `sep(a, b) > sep(b, a)`. Los pares que no se pisan no imponen orden: contarlos
 * arma ciclos que terminan pintando piezas de atrás encima de las de adelante. Entre las que están
 * listas va primero la de menor suma de coordenadas del centro, que también rompe los ciclos.
 */
export function isometricPaintOrder(mod: FurnitureModule, catalog: FurnitureCatalog): PanelSpec[] {
  const pending = buildFurniturePanels(mod, catalog)
    .filter(
      (p) =>
        p.role !== 'compartmentHit' &&
        p.role !== 'drawerSide' &&
        p.role !== 'drawerBox' &&
        p.role !== 'drawerBottom',
    )
    // El orden es estable: a igual suma queda el de las piezas.
    .sort((a, b) => centerSum(a) - centerSum(b));
  const before = (a: PanelSpec, b: PanelSpec): boolean =>
    overlapsOnScreen(a, b) && separation(a, b) > separation(b, a) + EPS;

  const order: PanelSpec[] = [];
  while (pending.length > 0) {
    const ready = pending.findIndex((p) => !pending.some((q) => q !== p && before(q, p)));
    order.push(...pending.splice(Math.max(0, ready), 1));
  }
  return order;
}

/** Aclara (`amount` > 0, hacia el blanco) u oscurece (`amount` < 0) un color hex. */
function shade(hex: string, amount: number): string {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
  const channels = [1, 3, 5].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16);
    const mixed = amount > 0 ? v + (255 - v) * amount : v * (1 + amount);
    return Math.round(mixed).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

/** SVG de la vista isométrica, en mm (viewBox), sin width ni height. */
export function furnitureIsometricSvg(mod: FurnitureModule, catalog: FurnitureCatalog): string {
  const us: number[] = [];
  const vs: number[] = [];
  /** Proyección con el observador en (+X, +Y, +Z), de metros a mm. */
  const project = (x: number, y: number, z: number): string => {
    const u = (x - z) * COS_30 * 1000;
    const v = (-y + (x + z) * SIN_30) * 1000;
    us.push(u);
    vs.push(v);
    return `${num(u)},${num(v)}`;
  };
  const face = (corners: [number, number, number][], fill: string): string =>
    tag('polygon', { points: corners.map((c) => project(...c)).join(' '), fill });

  const pieces = isometricPaintOrder(mod, catalog).map((p) => {
    const [x0, y0, z0] = AXES.map((i) => p.position[i] - p.size[i] / 2);
    const [x1, y1, z1] = AXES.map((i) => p.position[i] + p.size[i] / 2);
    const color = panelColor(mod, p, catalog);
    const top = face(
      [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]],
      shade(color, 0.25),
    );
    const front = face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], color);
    const side = face(
      [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]],
      shade(color, -0.25),
    );
    return tag('g', {}, top + front + side);
  });

  const font = (Math.max(mod.width, mod.height) * 1000) / 25;
  const margin = font / 2;
  const left = Math.min(...us) - margin;
  const top = Math.min(...vs) - margin;
  const viewBox = [left, top, Math.max(...us) + margin - left, Math.max(...vs) + margin - top]
    .map(num)
    .join(' ');
  return tag(
    'svg',
    { xmlns: 'http://www.w3.org/2000/svg', viewBox },
    tag(
      'g',
      { stroke: LINE_COLOR, 'stroke-width': font / 12, 'stroke-linejoin': 'round' },
      pieces.join(''),
    ),
  );
}

/** Dibujos de un mueble según el ajuste del presupuesto; `undefined` con 'none'. */
export function furnitureDrawings(
  mod: FurnitureModule,
  catalog: FurnitureCatalog,
  setting: QuoteDrawingsSetting,
): FurnitureDrawings | undefined {
  if (setting === 'none') return undefined;
  const elevation = furnitureElevationSvg(mod, catalog);
  if (setting === 'elevation') return { elevation };
  return { elevation, isometric: furnitureIsometricSvg(mod, catalog) };
}
