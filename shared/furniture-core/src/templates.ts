/**
 * Plantillas por defecto de muebles y categorías de la paleta.
 */

import { newId } from './structure';
import type { FurnitureBuilderType, FurnitureCompartment, FurnitureFronts } from './types';

export type FurniturePaletteCategory = 'base' | 'wall' | 'tall' | 'drawer';

export type FurnitureTemplate = {
  type: FurnitureBuilderType;
  category: FurniturePaletteCategory;
  name: string;
  shortLabel: string;
  /** Color de acabado / marco (hex). */
  frameColor: string;
  defaultWidth: number;
  defaultHeight: number;
  defaultDepth: number;
  /** Espesor de tablero (m), p. ej. 18 mm. */
  defaultThickness: number;
  /** Número inicial de vanos (2 o 3 típicamente). */
  defaultCompartmentCount: number;
  defaultHasBackPanel: boolean;
};

export const FURNITURE_TEMPLATES: FurnitureTemplate[] = [
  {
    type: 'base_cabinet',
    category: 'base',
    name: 'Mueble bajo',
    shortLabel: 'Bajo',
    frameColor: '#8b7355',
    defaultWidth: 0.6,
    defaultHeight: 0.8,
    defaultDepth: 0.5,
    defaultThickness: 0.018,
    defaultCompartmentCount: 2,
    defaultHasBackPanel: true,
  },
  {
    type: 'wall_cabinet',
    category: 'wall',
    name: 'Mueble alto de pared',
    shortLabel: 'Alto',
    frameColor: '#a8a29e',
    defaultWidth: 0.6,
    defaultHeight: 0.6,
    defaultDepth: 0.35,
    defaultThickness: 0.018,
    defaultCompartmentCount: 2,
    defaultHasBackPanel: true,
  },
  {
    type: 'tall_cabinet',
    category: 'tall',
    name: 'Columna / torre',
    shortLabel: 'Columna',
    frameColor: '#57534e',
    defaultWidth: 0.6,
    defaultHeight: 2.0,
    defaultDepth: 0.6,
    defaultThickness: 0.018,
    defaultCompartmentCount: 3,
    defaultHasBackPanel: true,
  },
  {
    type: 'drawer_unit',
    category: 'drawer',
    name: 'Cajonera',
    shortLabel: 'Cajonera',
    frameColor: '#78716c',
    defaultWidth: 0.5,
    defaultHeight: 0.72,
    defaultDepth: 0.56,
    defaultThickness: 0.018,
    defaultCompartmentCount: 1,
    defaultHasBackPanel: true,
  },
];

export function getFurnitureTemplate(type: FurnitureBuilderType): FurnitureTemplate {
  const t = FURNITURE_TEMPLATES.find((x) => x.type === type);
  if (!t) throw new Error(`Unknown furniture type: ${type}`);
  return t;
}

/** Cantidad de cajones de la plantilla Cajonera. */
export const DRAWER_UNIT_DEFAULT_DRAWERS = 3;

/**
 * Frentes por defecto de una plantilla, para los vanos dados y el alto del mueble.
 * Mueble bajo, alto de pared y columna: una puerta a todo el alto por vano, con bisagra a la
 * izquierda en el primer vano y a la derecha en el resto. Cajonera: 3 cajones de igual alto por
 * vano. Las alturas ya suman `height` (el resto del redondeo queda en la zona de arriba).
 */
export function defaultFrontsForTemplate(
  type: FurnitureBuilderType,
  compartments: readonly Pick<FurnitureCompartment, 'id'>[],
  height: number,
): FurnitureFronts {
  const fronts: FurnitureFronts = {};
  compartments.forEach((c, i) => {
    if (type === 'drawer_unit') {
      const each = Math.round((height / DRAWER_UNIT_DEFAULT_DRAWERS) * 1e4) / 1e4;
      fronts[c.id] = Array.from({ length: DRAWER_UNIT_DEFAULT_DRAWERS }, (_, n) => ({
        id: newId(),
        kind: 'drawer' as const,
        height: n < DRAWER_UNIT_DEFAULT_DRAWERS - 1 ? each : height - each * n,
      }));
    } else {
      fronts[c.id] = [{ id: newId(), kind: 'door', hinge: i === 0 ? 'left' : 'right', height }];
    }
  });
  return fronts;
}

export const PALETTE_CATEGORY_LABELS: Record<
  FurniturePaletteCategory,
  { title: string; hint: string }
> = {
  base: { title: 'Muebles bajos', hint: 'Unidades de suelo' },
  wall: { title: 'Muebles altos', hint: 'Colgados en pared' },
  tall: { title: 'Columnas', hint: 'Torres a altura completa' },
  drawer: { title: 'Cajoneras', hint: 'Cuerpos con cajones' },
};

export const PALETTE_CATEGORY_ORDER: FurniturePaletteCategory[] = [
  'base',
  'wall',
  'tall',
  'drawer',
];
