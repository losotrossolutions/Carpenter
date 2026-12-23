import { buildSlideSeries, SLIDE_SERIES_MAX_ITEMS, type SlideSeriesInput } from './catalogSeries';

const BASE: SlideSeriesInput = {
  family: 'telescopica-45',
  fromMm: 300,
  toMm: 550,
  stepMm: 50,
  firstPrice: 7000,
  stepPrice: 600,
  unit: 'pair',
  sideClearanceMm: 12.5,
};

function itemsOf(input: Partial<SlideSeriesInput>) {
  const result = buildSlideSeries({ ...BASE, ...input });
  if ('error' in result) throw new Error(result.error);
  return result.items;
}

describe('serie de correderas', () => {
  it('de 300 a 550 mm cada 50 da 6 correderas de la familia', () => {
    const items = itemsOf({});
    expect(items.map((item) => item.lengthM)).toEqual([0.3, 0.35, 0.4, 0.45, 0.5, 0.55]);
    expect(items.map((item) => item.price)).toEqual([7000, 7600, 8200, 8800, 9400, 10_000]);
    expect(items[0]).toEqual({
      code: 'slide-telescopica-45-300',
      name: 'Corredera telescopica-45 · 300 mm',
      kind: 'slide',
      unit: 'pair',
      family: 'telescopica-45',
      lengthM: 0.3,
      sideClearanceM: 0.0125,
      price: 7000,
    });
    expect(new Set(items.map((item) => item.code)).size).toBe(6);
    expect(items.every((item) => item.family === 'telescopica-45')).toBe(true);
  });

  it('redondea cada precio al centavo', () => {
    const items = itemsOf({ toMm: 400, firstPrice: 0.1, stepPrice: 0.2 });
    expect(items.map((item) => item.price)).toEqual([0.1, 0.3, 0.5]);
  });

  it('no pasa del largo final si el paso no lo alcanza justo', () => {
    expect(itemsOf({ toMm: 420 }).map((item) => item.lengthM)).toEqual([0.3, 0.35, 0.4]);
    expect(itemsOf({ toMm: 300 })).toHaveLength(1);
  });

  it.each<[string, Partial<SlideSeriesInput>]>([
    ['paso 0', { stepMm: 0 }],
    ['paso negativo', { stepMm: -50 }],
    ['paso no numérico', { stepMm: Number.NaN }],
    ['desde mayor que hasta', { fromMm: 600 }],
    ['largo menor que el mínimo', { fromMm: 50 }],
    ['largo mayor que el máximo', { toMm: 2050 }],
    ['largo con decimales', { fromMm: 300.5 }],
    ['holgura negativa', { sideClearanceMm: -1 }],
    ['holgura mayor que el máximo', { sideClearanceMm: 51 }],
    ['familia vacía', { family: '   ' }],
    ['familia que no entra en el código', { family: 'a'.repeat(100) }],
    ['precio inicial negativo', { firstPrice: -1 }],
    ['precio que queda negativo', { stepPrice: -2000 }],
    ['precio mayor que el máximo', { firstPrice: 999_999_999 }],
    ['demasiados ítems', { fromMm: 100, toMm: 100 + SLIDE_SERIES_MAX_ITEMS, stepMm: 1 }],
  ])('da error con %s', (_case, input) => {
    const result = buildSlideSeries({ ...BASE, ...input });
    expect(result).toEqual({ error: expect.any(String) });
  });
});
