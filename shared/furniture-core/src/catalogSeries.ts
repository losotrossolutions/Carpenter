import { CATALOG_LIMITS } from './catalogLimits';
import { roundMoney } from './cost';
import type { HardwareUnit } from './types';

/** Tope de correderas que puede crear una serie. */
export const SLIDE_SERIES_MAX_ITEMS = 50;

export type SlideSeriesInput = {
  family: string;
  /** Primer largo, último largo y paso, en mm enteros. */
  fromMm: number;
  toMm: number;
  stepMm: number;
  /** Precio del primer largo (ARS). */
  firstPrice: number;
  /** Aumento por cada paso (ARS). */
  stepPrice: number;
  unit: HardwareUnit;
  /** Holgura por lado (mm). */
  sideClearanceMm: number;
};

/** Corredera a crear, con la forma del alta de herrajes. */
export type SlideSeriesItem = {
  code: string;
  name: string;
  kind: 'slide';
  unit: HardwareUnit;
  family: string;
  lengthM: number;
  sideClearanceM: number;
  price: number;
};

export type SlideSeriesResult = { items: SlideSeriesItem[] } | { error: string };

const isWithin = (value: number, limits: { min: number; max: number }): boolean =>
  value >= limits.min && value <= limits.max;

/** Las correderas de una familia, de `fromMm` hasta `toMm` sin pasarse, o el motivo del rechazo. */
export function buildSlideSeries(input: SlideSeriesInput): SlideSeriesResult {
  const { fromMm, toMm, stepMm, firstPrice, stepPrice, unit } = input;
  const family = input.family.trim();
  const sideClearanceM = input.sideClearanceMm / 1000;

  if (family === '') return { error: 'Falta la familia.' };
  if (![fromMm, toMm, stepMm].every(Number.isInteger)) {
    return { error: 'Los largos y el paso van en milímetros enteros.' };
  }
  if (stepMm <= 0) return { error: 'El paso tiene que ser mayor que 0.' };
  if (fromMm > toMm) return { error: 'El largo inicial no puede superar al final.' };
  if (![fromMm, toMm].every((mm) => isWithin(mm / 1000, CATALOG_LIMITS.slideLengthM))) {
    const { min, max } = CATALOG_LIMITS.slideLengthM;
    return { error: `Los largos van de ${min * 1000} a ${max * 1000} mm.` };
  }
  if (!isWithin(sideClearanceM, CATALOG_LIMITS.sideClearanceM)) {
    const { min, max } = CATALOG_LIMITS.sideClearanceM;
    return { error: `La holgura va de ${min * 1000} a ${max * 1000} mm.` };
  }

  const count = Math.floor((toMm - fromMm) / stepMm) + 1;
  if (count > SLIDE_SERIES_MAX_ITEMS) {
    return { error: `La serie admite hasta ${SLIDE_SERIES_MAX_ITEMS} correderas.` };
  }

  const items: SlideSeriesItem[] = [];
  for (let i = 0; i < count; i += 1) {
    const mm = fromMm + i * stepMm;
    const price = roundMoney(firstPrice + i * stepPrice);
    if (!isWithin(price, CATALOG_LIMITS.price)) {
      return { error: `El precio de ${mm} mm queda fuera de los límites.` };
    }
    const code = `slide-${family}-${mm}`;
    const name = `Corredera ${family} · ${mm} mm`;
    if (code.length > CATALOG_LIMITS.code.max || name.length > CATALOG_LIMITS.name.max) {
      return { error: 'El nombre de la familia es demasiado largo.' };
    }
    items.push({
      code,
      name,
      kind: 'slide',
      unit,
      family,
      lengthM: mm / 1000,
      sideClearanceM,
      price,
    });
  }
  return { items };
}
