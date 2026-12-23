import { roundMoney } from './cost';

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
  adjustmentPercent: { min: -90, max: 1000 },
  /** Pasos de redondeo de un ajuste masivo (ARS). */
  roundTo: [0.01, 1, 10, 100],
} as const;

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
