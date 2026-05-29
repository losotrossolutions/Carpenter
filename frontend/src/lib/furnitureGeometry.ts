import type { FurnitureModule } from '@/store/furnitureTypes';
import { shelfPanelFullId } from '@/store/furnitureTypes';
import { boundaryFloorY, innerVerticalShelfBounds } from '@/lib/furnitureStructure';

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

/** Centro X local y mitad del ancho interior útil del vano (para guías de balda). */
export function compartmentInnerHalfWidth(
  mod: FurnitureModule,
  compartmentId: string,
): { centerX: number; halfInnerW: number } {
  const W = mod.width;
  const t = Math.min(mod.thickness, W / 4, mod.height / 4, mod.depth / 4);
  const tSafe = Math.max(0.008, t);
  const comps = mod.compartments.length > 0 ? mod.compartments : [{ id: 'fallback', width: W }];
  let acc = -W / 2;
  for (const c of comps) {
    const innerCw = Math.max(0.02, c.width - 2 * tSafe);
    if (c.id === compartmentId) {
      return { centerX: acc + c.width / 2, halfInnerW: innerCw / 2 };
    }
    acc += c.width;
  }
  return { centerX: 0, halfInnerW: Math.max(0.02, W - 2 * tSafe) / 2 };
}

/**
 * Genera paneles con ids estables para materiales y coste:
 * … separator-N, shelf-b{n}-{compartmentId}, comp-hit-s{idx}-{compartmentId}
 */
export function buildFurniturePanels(mod: FurnitureModule): PanelSpec[] {
  const W = mod.width;
  const H = mod.height;
  const D = mod.depth;
  const t = Math.min(mod.thickness, W / 4, H / 4, D / 4);
  const tSafe = Math.max(0.008, t);

  const innerW = Math.max(0.02, W - 2 * tSafe);
  const innerH = Math.max(0.02, H - 2 * tSafe);
  const innerD = Math.max(0.02, D - (mod.hasBackPanel ? tSafe : 0));

  const panels: PanelSpec[] = [];

  panels.push({
    id: 'panel-left',
    role: 'sideLeft',
    position: [-W / 2 + tSafe / 2, H / 2, 0],
    size: [tSafe, H, D],
  });
  panels.push({
    id: 'panel-right',
    role: 'sideRight',
    position: [W / 2 - tSafe / 2, H / 2, 0],
    size: [tSafe, H, D],
  });
  panels.push({
    id: 'panel-bottom',
    role: 'bottom',
    position: [0, tSafe / 2, 0],
    size: [innerW, tSafe, D],
  });
  panels.push({
    id: 'panel-top',
    role: 'top',
    position: [0, H - tSafe / 2, 0],
    size: [innerW, tSafe, D],
  });

  if (mod.hasBackPanel) {
    panels.push({
      id: 'panel-back',
      role: 'back',
      position: [0, H / 2, -D / 2 + tSafe / 2],
      size: [innerW, innerH, tSafe],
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
      position: [accX, H / 2, mod.hasBackPanel ? -tSafe / 4 : 0],
      size: [tSafe, innerH, innerD],
    });
  }

  accX = -W / 2;
  for (let i = 0; i < n; i++) {
    const wi = comps[i].width;
    const centerX = accX + wi / 2;
    const innerCw = Math.max(0.02, wi - 2 * tSafe);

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
        position: [centerX, centerY, 0],
        size: [innerCw * 0.995, Math.max(0.02, sec.height) * 0.92, innerD * 0.88],
      });
      cumY = top;
    }

    for (let b = 0; b < secs.length - 1; b++) {
      const yJoint = boundaryFloorY(secs, b, yMin);
      panels.push({
        id: shelfPanelFullId(comps[i].id, b),
        role: 'shelf',
        position: [centerX, yJoint, mod.hasBackPanel ? -tSafe / 4 : 0],
        size: [innerCw * 0.98, tSafe, innerD * 0.95],
      });
    }

    accX += wi;
  }

  return panels;
}
