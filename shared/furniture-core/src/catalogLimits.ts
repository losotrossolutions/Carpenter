import { roundMoney } from './cost';
import type { HingeDrilling, SlideDrilling } from './types';

/** Límites del catálogo (medidas en m, precios en ARS): los comparten los DTO y la UI. */
export const CATALOG_LIMITS = {
  /** A 2 decimales; el de un tablero, además, mayor que 0. */
  price: { min: 0, max: 999_999_999.99 },
  boardThicknessM: { min: 0.001, max: 0.1 },
  boardSideM: { min: 0.3, max: 4 },
  edgeThicknessM: { min: 0.0001, max: 0.01 },
  edgeHeightM: { min: 0.005, max: 0.1 },
  slideLengthM: { min: 0.1, max: 2 },
  sideClearanceM: { min: 0, max: 0.05 },
  name: { max: 255 },
  code: { max: 100 },
  /** Metros por rollo de tapacanto. */
  rollLengthM: { min: 1, max: 1000 },
  /** Unidades o pares por caja de herraje (entero). */
  packQty: { min: 1, max: 1000 },
  /** Código del artículo en el proveedor. */
  supplierCode: { max: 100 },
  /** Placas enteras en stock (entero). */
  stockSheets: { min: 0, max: 99_999 },
  /** Stock de un herraje, en su unidad de venta (entero). */
  stockQty: { min: 0, max: 99_999 },
  /** Metros de tapacanto en stock, con hasta 2 decimales. */
  stockMeters: { min: 0, max: 99_999 },
  /** Retazos de tablero: cantidad (entero) y nota. */
  offcut: { qty: { min: 1, max: 999 }, note: { max: 255 } },
  supplier: {
    name: { max: 255 },
    phone: { max: 50 },
    email: { max: 255 },
    notes: { max: 1000 },
  },
  adjustmentPercent: { min: -90, max: 1000 },
  /** Pasos de redondeo de un ajuste masivo (ARS). */
  roundTo: [0.01, 1, 10, 100],
  /** Medidas de perforación de bisagras y correderas; `maxHoles`, por corredera. */
  drilling: {
    diameterM: { min: 0.002, max: 0.04 },
    depthM: { min: 0.002, max: 0.03 },
    distanceM: { min: 0, max: 0.2 },
    maxHoles: 10,
  },
} as const;

/** Qué límite de `CATALOG_LIMITS.drilling` usa cada medida. */
export type DrillingLimit = 'diameterM' | 'depthM' | 'distanceM';

/** Medidas de perforación de cada tipo de herraje y su límite (`holesFromFrontM`: cada valor). */
export const DRILLING_FIELD_LIMITS: {
  hinge: Record<keyof HingeDrilling, DrillingLimit>;
  slide: Record<keyof SlideDrilling, DrillingLimit>;
} = {
  hinge: {
    cupDiameterM: 'diameterM',
    cupDepthM: 'depthM',
    cupEdgeDistanceM: 'distanceM',
    endOffsetM: 'distanceM',
    plateSetbackM: 'distanceM',
    plateHoleSpacingM: 'distanceM',
    plateHoleDiameterM: 'diameterM',
    plateHoleDepthM: 'depthM',
  },
  slide: {
    axisHeightM: 'distanceM',
    holesFromFrontM: 'distanceM',
    holeDiameterM: 'diameterM',
    holeDepthM: 'depthM',
  },
};

/** Catálogo al que pertenece un ítem. */
export type CatalogEntity = 'material' | 'edgeBanding' | 'hardware';

/** Alcance de un ajuste masivo: todo el catálogo o una lista de ids. */
export type CatalogTargets = {
  materials?: 'all' | string[];
  edgeBandings?: 'all' | string[];
  hardware?: 'all' | string[];
};

/** Precio por m² a partir del de la placa entera, a 2 decimales con la mitad hacia arriba. */
export function pricePerM2FromBoard(boardPrice: number, lengthM: number, widthM: number): number {
  return roundMoney(boardPrice / (lengthM * widthM));
}

/** Precio de la placa entera (informativo). */
export function boardPriceFromM2(pricePerM2: number, lengthM: number, widthM: number): number {
  return roundMoney(pricePerM2 * lengthM * widthM);
}
