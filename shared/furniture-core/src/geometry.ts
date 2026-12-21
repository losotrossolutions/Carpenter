import { interiorDepth, resolveConstruction } from './construction';
import { drawerPanelId, frontPanelId } from './fronts';
import {
  DEFAULT_SLIDE_SIDE_CLEARANCE_M,
  normalizeHardwareConfig,
  slideForDepth,
} from './hardwareCatalog';
import { resolveBoardMaterialId } from './materials';
import type { FurnitureCatalog, FurnitureConstruction, FurnitureModule } from './types';
import { shelfPanelFullId } from './types';
import { boundaryFloorY, innerVerticalShelfBounds } from './structure';

/** Media anchura / fondo del taller virtual (m). */
export const WORKSPACE_HALF = 8;

export type PanelRole =
  | 'sideLeft'
  | 'sideRight'
  | 'top'
  | 'bottom'
  | 'back'
  | 'divider'
  | 'shelf'
  | 'door'
  | 'drawerFront'
  | 'drawerSide'
  | 'drawerBox'
  | 'drawerBottom'
  | 'compartmentHit';

export type PanelSpec = {
  id: string;
  role: PanelRole;
  /** Centro del panel en espacio local del mueble: origen en el centro del suelo del mueble, Y hacia arriba. */
  position: [number, number, number];
  /** Dimensiones del prisma (ancho X, alto Y, fondo Z). */
  size: [number, number, number];
};

/**
 * Limita el centro del mueble en planta para que el cuerpo quede dentro del taller virtual.
 */
export function clampFurnitureOnFloor(
  posX: number,
  posZ: number,
  width: number,
  depth: number,
): { posX: number; posZ: number } {
  const maxX = Math.max(0, WORKSPACE_HALF - width / 2);
  const maxZ = Math.max(0, WORKSPACE_HALF - depth / 2);
  return {
    posX: Math.min(maxX, Math.max(-maxX, posX)),
    posZ: Math.min(maxZ, Math.max(-maxZ, posZ)),
  };
}

/** Anchuras de vanos en orden izquierda → derecha. */
export function compartmentWidthsMeters(mod: FurnitureModule): number[] {
  if (mod.compartments.length === 0) return [mod.width];
  return mod.compartments.map((c) => c.width);
}

/** Posición X local del tabique entre `boundaryIndex` y `boundaryIndex + 1` (origen en el centro del suelo del mueble). */
export function compartmentBoundaryLocalX(mod: FurnitureModule, boundaryIndex: number): number {
  const W = mod.width;
  const comps = mod.compartments.length > 0 ? mod.compartments : [{ id: 'fallback', width: W }];
  let acc = -W / 2;
  for (let i = 0; i <= boundaryIndex && i < comps.length; i++) {
    acc += comps[i].width;
  }
  return acc;
}

/** Lado mínimo de cualquier panel (m): evita prismas degenerados con medidas absurdas. */
const MIN_PANEL_SIZE_M = 0.001;

const floorSize = (v: number): number => Math.max(MIN_PANEL_SIZE_M, v);

/** Catálogo mínimo para armar las piezas: tableros y, para las cajas de cajón, herrajes. */
type CoreCatalog = Pick<FurnitureCatalog, 'boards'> & Partial<Pick<FurnitureCatalog, 'hardware'>>;

/** Reparto en profundidad (Z local): cuerpo (laterales, tapas) e interior (tabiques, baldas). */
function depthLayout(mod: FurnitureModule): {
  front: number;
  bodyBack: number;
  innerBack: number;
  back: FurnitureConstruction['back'];
} {
  const { back } = resolveConstruction(mod);
  const D = mod.depth;
  const front = D / 2;
  const bodyBack = -D / 2 + (back.type === 'nailed' ? back.thickness : 0);
  const innerBack =
    back.type === 'grooved' ? -D / 2 + back.grooveOffset + back.thickness : bodyBack;
  return { front, bodyBack, innerBack, back };
}

/** Tramo libre en X (entre las caras de los paneles verticales vecinos) del vano `index`. */
function clearSpan(mod: FurnitureModule, index: number): { left: number; right: number } {
  const W = mod.width;
  const t = mod.thickness;
  const n = Math.max(1, mod.compartments.length);
  const i = Math.min(n - 1, Math.max(0, index));
  return {
    left: i === 0 ? -W / 2 + t : compartmentBoundaryLocalX(mod, i - 1) + t / 2,
    right: i === n - 1 ? W / 2 - t : compartmentBoundaryLocalX(mod, i) - t / 2,
  };
}

/** Ancho libre real (m) del vano `index`, entre las caras de los paneles verticales vecinos. */
export function compartmentClearWidth(mod: FurnitureModule, index: number): number {
  const { left, right } = clearSpan(mod, index);
  return Math.max(0, right - left);
}

/** Centro X local y mitad del ancho libre del vano (para guías de balda). */
export function compartmentInnerHalfWidth(
  mod: FurnitureModule,
  compartmentId: string,
): { centerX: number; halfInnerW: number } {
  const idx = mod.compartments.findIndex((c) => c.id === compartmentId);
  if (idx < 0) return { centerX: 0, halfInnerW: compartmentClearWidth(mod, 0) / 2 };
  const { left, right } = clearSpan(mod, idx);
  return { centerX: (left + right) / 2, halfInnerW: compartmentClearWidth(mod, idx) / 2 };
}

/**
 * Genera paneles con ids estables para materiales y coste:
 * … separator-N, shelf-b{n}-{compartmentId}, comp-hit-s{idx}-{compartmentId}
 *
 * Las medidas son las reales de corte, sin holguras visuales: cualquier separación para
 * distinguir piezas al dibujar corresponde a `FurnitureMesh`, nunca a este motor.
 */
export function buildFurniturePanels(
  mod: FurnitureModule,
  catalog?: CoreCatalog,
): PanelSpec[] {
  const W = mod.width;
  const H = mod.height;
  const t = mod.thickness;
  const { front, bodyBack, innerBack, back } = depthLayout(mod);
  const { shelves } = resolveConstruction(mod);
  const bodyDepth = front - bodyBack;
  const innerDepth = front - innerBack;
  const bodyZ = (bodyBack + front) / 2;
  const innerZ = (innerBack + front) / 2;

  const panels: PanelSpec[] = [];

  panels.push({
    id: 'panel-left',
    role: 'sideLeft',
    position: [-W / 2 + t / 2, H / 2, bodyZ],
    size: [floorSize(t), floorSize(H), floorSize(bodyDepth)],
  });
  panels.push({
    id: 'panel-right',
    role: 'sideRight',
    position: [W / 2 - t / 2, H / 2, bodyZ],
    size: [floorSize(t), floorSize(H), floorSize(bodyDepth)],
  });
  panels.push({
    id: 'panel-bottom',
    role: 'bottom',
    position: [0, t / 2, bodyZ],
    size: [floorSize(W - 2 * t), floorSize(t), floorSize(bodyDepth)],
  });
  panels.push({
    id: 'panel-top',
    role: 'top',
    position: [0, H - t / 2, bodyZ],
    size: [floorSize(W - 2 * t), floorSize(t), floorSize(bodyDepth)],
  });

  if (back.type === 'nailed') {
    panels.push({
      id: 'panel-back',
      role: 'back',
      position: [0, H / 2, -mod.depth / 2 + back.thickness / 2],
      size: [floorSize(W), floorSize(H), floorSize(back.thickness)],
    });
  } else if (back.type === 'grooved') {
    panels.push({
      id: 'panel-back',
      role: 'back',
      position: [0, H / 2, -mod.depth / 2 + back.grooveOffset + back.thickness / 2],
      size: [
        floorSize(W - 2 * t + 2 * back.grooveDepth),
        floorSize(H - 2 * t + 2 * back.grooveDepth),
        floorSize(back.thickness),
      ],
    });
  }

  const comps = mod.compartments.length > 0 ? mod.compartments : [{ id: 'fallback', width: W, sections: [] }];
  const n = comps.length;
  const { yMin, yMax } = innerVerticalShelfBounds(mod);
  const sectionSpan = Math.max(0.02, yMax - yMin);

  let accX = -W / 2;
  for (let k = 0; k < n - 1; k++) {
    accX += comps[k].width;
    panels.push({
      id: `separator-${k + 1}`,
      role: 'divider',
      position: [accX, H / 2, innerZ],
      size: [floorSize(t), floorSize(H - 2 * t), floorSize(innerDepth)],
    });
  }

  for (let i = 0; i < n; i++) {
    const { left, right } = clearSpan(mod, i);
    const centerX = (left + right) / 2;
    const clearW = compartmentClearWidth(mod, i);

    const secs = comps[i].sections?.length ? comps[i].sections : [{ id: 's', height: sectionSpan }];
    let cumY = yMin;
    for (let si = 0; si < secs.length; si++) {
      const sec = secs[si];
      const bottom = cumY;
      const top = cumY + sec.height;
      const centerY = (bottom + top) / 2;
      panels.push({
        id: `comp-hit-s${si}-${comps[i].id}`,
        role: 'compartmentHit',
        position: [centerX, centerY, innerZ],
        size: [
          floorSize(clearW * 0.995),
          floorSize(Math.max(0.02, sec.height) * 0.92),
          floorSize(innerDepth * 0.88),
        ],
      });
      cumY = top;
    }

    for (let b = 0; b < secs.length - 1; b++) {
      const yJoint = boundaryFloorY(secs, b, yMin);
      panels.push({
        id: shelfPanelFullId(comps[i].id, b),
        role: 'shelf',
        position: [centerX, yJoint, (innerBack + front - shelves.frontSetback) / 2],
        size: [
          floorSize(clearW - shelves.widthClearance),
          floorSize(t),
          floorSize(innerDepth - shelves.frontSetback),
        ],
      });
    }
  }

  panels.push(...buildFrontPanels(mod, catalog));
  panels.push(...buildDrawerBoxPanels(mod, catalog));

  return panels;
}

/**
 * Frentes superpuestos al cuerpo, delante del frente (`z = D/2 + espesor/2`). Las medidas salen de
 * la grilla de vanos (cara exterior del lateral en los extremos, centro del tabique entre vanos)
 * menos la luz `g`, que se reparte mitad por lado. Espesor: el del material de frentes si está en
 * el catálogo; si no, el del cuerpo.
 */
function buildFrontPanels(
  mod: FurnitureModule,
  catalog?: CoreCatalog,
): PanelSpec[] {
  const out: PanelSpec[] = [];
  if (!mod.fronts || mod.compartments.length === 0) return out;
  const { gap: g } = resolveConstruction(mod).fronts;
  const n = mod.compartments.length;

  const thicknessFor = (id: string, role: 'door' | 'drawerFront'): number => {
    if (!catalog) return mod.thickness;
    const matId = resolveBoardMaterialId(mod, { id, role }, catalog);
    return catalog.boards.find((m) => m.id === matId)?.thickness ?? mod.thickness;
  };

  for (let i = 0; i < n; i++) {
    const c = mod.compartments[i];
    const zones = mod.fronts[c.id] ?? [];
    const gridLeft = i === 0 ? -mod.width / 2 : compartmentBoundaryLocalX(mod, i - 1);
    const gridRight = i === n - 1 ? mod.width / 2 : compartmentBoundaryLocalX(mod, i);
    const gridW = gridRight - gridLeft;
    let y0 = 0;
    zones.forEach((z, zi) => {
      const zoneBottom = y0;
      y0 += z.height;
      if (z.kind === 'open') return;
      const h = floorSize(z.height - g);
      const y = zoneBottom + z.height / 2;
      const role = z.kind === 'door' ? 'door' : 'drawerFront';
      const place = (id: string, width: number, x: number): void => {
        const th = thicknessFor(id, role);
        out.push({
          id,
          role,
          position: [x, y, mod.depth / 2 + th / 2],
          size: [floorSize(width), h, floorSize(th)],
        });
      };
      if (z.kind === 'door' && z.hinge === 'double') {
        const leaf = (gridW - g) / 2 - g / 2;
        place(frontPanelId(c.id, zi, 'l'), leaf, gridLeft + g / 2 + leaf / 2);
        place(frontPanelId(c.id, zi, 'r'), leaf, gridRight - g / 2 - leaf / 2);
      } else {
        place(frontPanelId(c.id, zi), gridW - g, (gridLeft + gridRight) / 2);
      }
    });
  }
  return out;
}

/** Luz entre el fondo de la caja y el piso de su zona (m): la caja no apoya en el tablero. */
const DRAWER_BOX_LIFT_M = 0.005;

/**
 * Cajas de los cajones: dos laterales, frente interior, contrafrente y fondo. Cada caja usa la
 * corredera más larga de la familia elegida que entre en el fondo interior; sin catálogo de
 * herrajes, sin familia o sin corredera que entre, el cajón no genera caja.
 *
 * La caja va centrada en el vano, con su frente en la cara delantera del cuerpo (`z = D/2`)
 * y hacia atrás el largo de la corredera. El fondo va clavado debajo de laterales, frente y
 * contrafrente, y el punto más bajo de la caja queda 5 mm sobre el piso de la zona (o sobre la
 * base del mueble, si es más alto).
 */
function buildDrawerBoxPanels(mod: FurnitureModule, catalog?: CoreCatalog): PanelSpec[] {
  const out: PanelSpec[] = [];
  if (!mod.fronts || !catalog?.hardware || mod.compartments.length === 0) return out;
  const { slideFamily } = normalizeHardwareConfig(mod.hardwareConfig, { hardware: catalog.hardware });
  if (slideFamily === null) return out;
  const slide = slideForDepth({ hardware: catalog.hardware }, slideFamily, interiorDepth(mod));
  if (slide === null || slide.lengthM === null) return out;

  const construction = resolveConstruction(mod);
  const L = slide.lengthM;
  const sideClearance = slide.sideClearanceM ?? DEFAULT_SLIDE_SIDE_CLEARANCE_M;
  const { gap: g } = construction.fronts;
  const tb = construction.back.thickness;
  const tc =
    catalog.boards.find(
      (m) => m.id === resolveBoardMaterialId(mod, { id: '', role: 'drawerSide' }, catalog),
    )?.thickness ?? mod.thickness;
  const zFront = mod.depth / 2;

  mod.compartments.forEach((c, i) => {
    const zones = mod.fronts?.[c.id] ?? [];
    const { left, right } = clearSpan(mod, i);
    const centerX = (left + right) / 2;
    const bw = floorSize(compartmentClearWidth(mod, i) - 2 * sideClearance);
    let y0 = 0;
    zones.forEach((z, zi) => {
      const zoneBottom = y0;
      y0 += z.height;
      if (z.kind !== 'drawer') return;
      const bh = floorSize(Math.max(0.06, z.height - g - construction.drawers.heightReduction));
      const low = Math.max(zoneBottom, mod.thickness) + DRAWER_BOX_LIFT_M;
      const yBox = low + tb + bh / 2;
      const zMid = zFront - L / 2;
      const sideX = bw / 2 - tc / 2;
      const boxW = floorSize(bw - 2 * tc);
      out.push(
        {
          id: drawerPanelId(c.id, zi, 'side-l'),
          role: 'drawerSide',
          position: [centerX - sideX, yBox, zMid],
          size: [floorSize(tc), bh, floorSize(L)],
        },
        {
          id: drawerPanelId(c.id, zi, 'side-r'),
          role: 'drawerSide',
          position: [centerX + sideX, yBox, zMid],
          size: [floorSize(tc), bh, floorSize(L)],
        },
        {
          id: drawerPanelId(c.id, zi, 'front'),
          role: 'drawerBox',
          position: [centerX, yBox, zFront - tc / 2],
          size: [boxW, bh, floorSize(tc)],
        },
        {
          id: drawerPanelId(c.id, zi, 'back'),
          role: 'drawerBox',
          position: [centerX, yBox, zFront - L + tc / 2],
          size: [boxW, bh, floorSize(tc)],
        },
        {
          id: drawerPanelId(c.id, zi, 'bottom'),
          role: 'drawerBottom',
          position: [centerX, low + tb / 2, zMid],
          size: [bw, floorSize(tb), floorSize(L)],
        },
      );
    });
  });
  return out;
}
