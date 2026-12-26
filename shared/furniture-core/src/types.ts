/**
 * Tipos del mueble paramétrico (lógica de carpintería compartida entre frontend y backend).
 */

import type { DEFAULT_HINGE_DRILLING, DEFAULT_SLIDE_DRILLING } from './machining';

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
  /** Material por defecto de los frentes; si falta, el del cuerpo. */
  frontsMaterialId?: string;
  overrides: {
    /** p. ej. panel-left, separator-1, … */
    panels: Record<string, string>;
    /** Clave = id de panel `shelf-b{n}-{compartmentId}` */
    shelves: Record<string, string>;
    /** id de FurnitureCompartment (interior de vano) o `comp-hit-{cid}-s{idx}` por sección */
    compartments: Record<string, string>;
    /** Clave = id de panel de frente `front-{cid}-z{n}[-l|-r]`. Si falta (datos viejos), `{}`. */
    fronts?: Record<string, string>;
  };
};

export type FrontKind = 'open' | 'door' | 'drawer';
export type DoorHinge = 'left' | 'right' | 'double';

/** Zona de frente de un vano, apilada de abajo hacia arriba. */
export type FrontZone = {
  id: string;
  /** Alto de la zona (m). Las zonas de un vano suman el alto del mueble. */
  height: number;
  kind: FrontKind;
  /** Solo puertas: lado de las bisagras, o doble hoja. */
  hinge?: DoorHinge;
};

/** Clave = id de vano. Un vano ausente o sin zonas = abierto. */
export type FurnitureFronts = Record<string, FrontZone[]>;

/** Cómo se arma el mueble en el taller (medidas en m). */
export type FurnitureConstruction = {
  back: {
    /** none: sin trasera; nailed: clavada por detrás; grooved: en ranura. */
    type: 'none' | 'nailed' | 'grooved';
    /** Espesor de la trasera, p. ej. 0.003. */
    thickness: number;
    /** Material de la trasera; si falta, el primero del catálogo con ese espesor. */
    materialId?: string;
    /** Solo grooved: profundidad de la ranura. */
    grooveDepth: number;
    /** Solo grooved: distancia de la ranura al canto trasero. */
    grooveOffset: number;
  };
  shelves: {
    /** Retranqueo de las baldas respecto del frente. */
    frontSetback: number;
    /** Holgura total en el ancho de cada balda, para que entre sin forzar. */
    widthClearance: number;
  };
  fronts: {
    /** Luz de los frentes superpuestos (m): se reparte mitad por lado. */
    gap: number;
  };
  drawers: {
    /** Cuánto menos alto que su frente es la caja del cajón (m). */
    heightReduction: number;
    /** Material de la caja (laterales, frente y contrafrente); si falta, el del cuerpo. */
    boxMaterialId?: string;
  };
};

/** Valores por defecto del taller. */
export const DEFAULT_CONSTRUCTION: FurnitureConstruction = {
  back: { type: 'nailed', thickness: 0.003, grooveDepth: 0.008, grooveOffset: 0.015 },
  shelves: { frontSetback: 0.02, widthClearance: 0.001 },
  fronts: { gap: 0.003 },
  drawers: { heightReduction: 0.06 },
};

/** Límites de `FurnitureConstruction` (m): los comparten la normalización, el DTO y la UI. */
export const CONSTRUCTION_LIMITS = {
  backThickness: { min: 0.002, max: 0.02 },
  grooveDepth: { min: 0.002, max: 0.015 },
  grooveOffset: { min: 0, max: 0.05 },
  shelfFrontSetback: { min: 0, max: 0.1 },
  shelfWidthClearance: { min: 0, max: 0.005 },
  frontGap: { min: 0.001, max: 0.006 },
  drawerHeightReduction: { min: 0.03, max: 0.1 },
} as const;

/**
 * Lado de una pieza donde va tapacanto. L1/L2 son los cantos largos (paralelos al frente; L1 es
 * siempre el frontal y L2 el trasero); A1/A2 son los extremos: abajo/arriba en laterales y
 * tabiques, izquierda/derecha en base, tapa y baldas.
 */
export type EdgeSide = 'L1' | 'L2' | 'A1' | 'A2';

export const EDGE_SIDES: readonly EdgeSide[] = ['L1', 'L2', 'A1', 'A2'];

/** Tapacantos del mueble: valor por defecto y excepciones por pieza. */
export type EdgeConfig = {
  /** Tapacanto que llevan por defecto los lados L1 de las piezas vistas; null = sin tapacanto. */
  defaultEdgeBandingId: string | null;
  /**
   * Clave = id de panel. Por lado: id de tapacanto, o null = sin tapacanto aunque el defecto
   * lo ponga. Un lado ausente hereda el valor por defecto de su rol.
   */
  overrides: Record<string, Partial<Record<EdgeSide, string | null>>>;
};

export const DEFAULT_EDGE_CONFIG: EdgeConfig = { defaultEdgeBandingId: null, overrides: {} };

export type FurnitureModule = {
  id: string;
  /** Nombre del mueble para listados (plan de corte); el backend lo copia de la fila. */
  name?: string | null;
  type: FurnitureBuilderType;
  width: number;
  height: number;
  depth: number;
  thickness: number;
  /** Vanos de izquierda a derecha; anchuras suman `width`. */
  compartments: FurnitureCompartment[];
  /** Derivado de `construction.back.type !== 'none'`; se mantiene por compatibilidad. */
  hasBackPanel: boolean;
  posX: number;
  posZ: number;
  frameColor: string;
  /** Si falta (datos viejos), se rellena en `normalizeFurnitureModule`. */
  construction?: FurnitureConstruction;
  /** Si falta, se rellena en `normalizeFurnitureModule`. */
  materialConfig?: FurnitureMaterialConfig;
  /** Tapacantos por pieza. Si falta, se rellena en `normalizeFurnitureModule`. */
  edgeConfig?: EdgeConfig;
  /** Zonas de frente por vano. Si falta (datos viejos), se rellena con `{}` (todo abierto). */
  fronts?: FurnitureFronts;
  /** Herrajes elegidos. Si falta (datos viejos), se rellena en `normalizeFurnitureModule`. */
  hardwareConfig?: HardwareConfig;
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
  /** Espesor del tablero (m). */
  thickness: number;
  /** Precio por m² de una cara de tablero. */
  pricePerM2: number;
  /** Largo de la placa comercial (m): la mayor de las dos medidas; la veta corre a lo largo. */
  boardLengthM: number;
  /** Ancho de la placa comercial (m): la menor de las dos medidas. */
  boardWidthM: number;
  /** Si el tablero tiene veta: sus piezas no se giran en el plan de corte. */
  hasGrain: boolean;
  /** Color del tablero en hex (`#rrggbb`), para dibujarlo; si falta, `tintForRole`. */
  color?: string;
  /** Proveedor del artículo; ausente o null = sin proveedor. */
  supplierId?: string | null;
  /** Código del artículo en el proveedor. */
  supplierCode?: string | null;
};

/** Tapacanto del catálogo, reducido a lo que necesita el motor. */
export type EdgeBandingRef = {
  id: string;
  name: string;
  /** Espesor del tapacanto (m). */
  thickness: number;
  /** Si true, su espesor se descuenta de la medida de corte en cada canto donde se aplica. */
  discount: boolean;
  /** Precio por metro lineal. */
  pricePerMeter: number;
  /** Proveedor del artículo; ausente o null = sin proveedor. */
  supplierId?: string | null;
  /** Código del artículo en el proveedor. */
  supplierCode?: string | null;
  /** Metros por rollo; ausente o null = se compra por metro. */
  rollLengthM?: number | null;
};

export type HardwareKind = 'hinge' | 'slide' | 'handle';
export type HardwareUnit = 'unit' | 'pair';

/** Herraje del catálogo, reducido a lo que necesita el motor. */
export type HardwareRef = {
  id: string;
  name: string;
  kind: HardwareKind;
  /** Precio por unidad de venta (unidad o par). */
  price: number;
  unit: HardwareUnit;
  /** Solo correderas: largo (m). */
  lengthM: number | null;
  /** Solo correderas: familia (p. ej. "telescopica-45"). */
  family: string | null;
  /** Solo correderas: holgura por lado entre caja y cuerpo (m). */
  sideClearanceM: number | null;
  /** Bisagras y correderas: medidas de perforación; ausente o null = las del motor. */
  drilling?: HingeDrilling | SlideDrilling | null;
  /** Proveedor del artículo; ausente o null = sin proveedor. */
  supplierId?: string | null;
  /** Código del artículo en el proveedor. */
  supplierCode?: string | null;
  /** Unidades o pares (según `unit`) por caja; ausente o null = suelto. */
  packQty?: number | null;
};

/** Medidas de perforación cargadas en una bisagra; lo que falta toma el valor del motor. */
export type HingeDrilling = Partial<typeof DEFAULT_HINGE_DRILLING>;

/** Medidas de perforación cargadas en una corredera; lo que falta toma el valor del motor. */
export type SlideDrilling = Partial<Omit<typeof DEFAULT_SLIDE_DRILLING, 'holesFromFrontM'>> & {
  holesFromFrontM?: number[] | null;
};

/** Herrajes elegidos para el mueble; `null` = sin ese herraje. */
export type HardwareConfig = {
  hingeId: string | null;
  /** Familia de correderas; el largo se elige solo. */
  slideFamily: string | null;
  /** Manija de puertas y cajones; null = sin manija (p. ej. uñero). */
  handleId: string | null;
};

/** Catálogo que usa el motor: tableros, tapacantos y herrajes. */
export type FurnitureCatalog = {
  boards: readonly BoardMaterialRef[];
  edges: readonly EdgeBandingRef[];
  hardware: readonly HardwareRef[];
};
