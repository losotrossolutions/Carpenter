import type { EdgeConfig, FurnitureConstruction } from '@core/types';

export type Project = {
  id: string;
  name: string;
  createdAt: string;
};

export type Room = {
  id: string;
  projectId: string;
  width: number;
  height: number;
  depth: number;
};

export type Material = {
  id: string;
  name: string;
  price: string;
  code: string | null;
  color: string;
  /** Espesor del tablero (m). */
  thickness: number;
  /** Medidas de la placa comercial (m). */
  boardWidth: number;
  boardHeight: number;
};

/** Tapacanto del catálogo de la API (medidas en metros; el precio llega como string). */
export type EdgeBanding = {
  id: string;
  code: string | null;
  name: string;
  /** Espesor del tapacanto (m). */
  thickness: number;
  /** Alto del rollo (m). */
  height: number;
  color: string;
  /** Si true, su espesor se descuenta de la medida de corte. */
  discount: boolean;
  /** Precio por metro lineal (ARS). */
  pricePerMeter: string;
};

/** Mueble persistido en la API (medidas en metros). */
export type Furniture = {
  id: string;
  projectId: string;
  type: string;
  name: string | null;
  width: number;
  height: number;
  depth: number;
  thickness: number;
  hasBackPanel: boolean;
  /** Construcción (trasera, baldas); ausente en datos viejos. */
  construction?: FurnitureConstruction;
  /** Tapacantos por pieza; ausente en datos viejos. */
  edgeConfig?: EdgeConfig;
  posX: number;
  posZ: number;
  frameColor: string;
  compartments: { id: string; width: number; sections: { id: string; height: number }[] }[];
  materialConfig: {
    defaultMaterialId: string;
    overrides: {
      panels: Record<string, string>;
      shelves: Record<string, string>;
      compartments: Record<string, string>;
    };
  };
  createdAt?: string;
  updatedAt?: string;
};

export type ModuleItem = {
  id: string;
  roomId: string;
  type: string;
  width: number;
  height: number;
  depth: number;
  /** Centro del módulo en el eje X (ancho de la habitación), origen en el centro. */
  posX?: number;
  /** Centro del módulo en el eje Z (fondo de la habitación). */
  posZ?: number;
  materialId: string;
  material?: Material;
};

export type Quote = {
  id: string;
  projectId: string;
  totalPrice: string;
};

/** Línea del presupuesto: una pieza de un mueble (área de una cara × precio/m²). */
export type QuoteLine = {
  furnitureId: string;
  panelId: string;
  label: string;
  materialId: string;
  materialName: string;
  areaM2: number;
  unitPrice: string;
  cost: string;
};

/** Presupuesto con el detalle por pieza (las líneas no se guardan en la base). */
export type QuoteWithLines = Quote & { lines: QuoteLine[] };
