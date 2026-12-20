/**
 * Tipos del mueble paramétrico (lógica de carpintería compartida entre frontend y backend).
 */

export type FurnitureBuilderType = 'base_cabinet' | 'wall_cabinet' | 'tall_cabinet' | 'drawer_unit';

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

/** Id de panel de balda (parseable: boundary + compartmentId). */
export function shelfPanelFullId(compartmentId: string, boundaryIndex: number): string {
  return `shelf-b${boundaryIndex}-${compartmentId}`;
}

/** Material de tablero del catálogo, reducido a lo que necesita el motor. */
export type BoardMaterialRef = {
  id: string;
  name: string;
  /** Precio por m² de una cara de tablero. */
  pricePerM2: number;
};
