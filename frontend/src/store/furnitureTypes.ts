/**
 * Catálogo de tipos de mueble y plantillas por defecto (lógica de carpintería, solo frontend).
 */

export type FurnitureBuilderType = 'base_cabinet' | 'wall_cabinet' | 'tall_cabinet' | 'drawer_unit';

export type FurniturePaletteCategory = 'base' | 'wall' | 'tall' | 'drawer';

/** Tramo vertical editable dentro de un vano; las baldas son límites entre secciones. */
export type FurnitureSection = {
  id: string;
  /** Altura del hueco (m), de la junta inferior a la superior. La suma en el vano = altura interior útil. */
  height: number;
};

export type FurnitureCompartment = {
  id: string;
  /** Ancho del vano (m). La suma = `FurnitureModule.width`. */
  width: number;
  /** Secciones apiladas de abajo arriba; cada frontera entre secciones es una balda. */
  sections: FurnitureSection[];
};

/** @deprecated Solo migración JSON antiguo; no usar en lógica nueva. */
export type FurnitureShelfLegacy = {
  id: string;
  compartmentId: string;
  height: number;
};

/** Acabado de tablero: material por defecto y sustituciones por id de pieza (ver geometría). */
export type FurnitureMaterialConfig = {
  defaultMaterialId: string;
  overrides: {
    /** p. ej. panel-left, separator-1, … */
    panels: Record<string, string>;
    /** Clave = id de panel `shelf-b{n}-{compartmentId}` */
    shelves: Record<string, string>;
    /** id de FurnitureCompartment (interior de vano) o `comp-hit-{cid}-s{idx}` por sección */
    compartments: Record<string, string>;
  };
};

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

export type FurnitureModule = {
  id: string;
  type: FurnitureBuilderType;
  width: number;
  height: number;
  depth: number;
  thickness: number;
  /** Vanos de izquierda a derecha; anchuras suman `width`. */
  compartments: FurnitureCompartment[];
  hasBackPanel: boolean;
  posX: number;
  posZ: number;
  frameColor: string;
  /** Si falta, se rellena en `normalizeFurnitureModule`. */
  materialConfig?: FurnitureMaterialConfig;
  /**
   * Solo lectura al cargar datos viejos; `normalizeFurnitureModule` convierte a `sections` y no persiste.
   */
  shelves?: FurnitureShelfLegacy[];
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
    defaultCompartmentCount: 2,
    defaultHasBackPanel: true,
  },
];

export function getFurnitureTemplate(type: FurnitureBuilderType): FurnitureTemplate {
  const t = FURNITURE_TEMPLATES.find((x) => x.type === type);
  if (!t) throw new Error(`Unknown furniture type: ${type}`);
  return t;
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

/** Id de panel de balda (parseable: boundary + compartmentId). */
export function shelfPanelFullId(compartmentId: string, boundaryIndex: number): string {
  return `shelf-b${boundaryIndex}-${compartmentId}`;
}
