import { boardPriceFromM2, pricePerM2FromBoard } from './catalogLimits';

describe('conversión entre precio por placa y por m²', () => {
  it('pasa el precio de la placa a precio por m²', () => {
    expect(pricePerM2FromBoard(120_780, 2.75, 1.83)).toBe(24_000);
    expect(pricePerM2FromBoard(95_000, 2.75, 1.83)).toBe(18_877.3);
  });

  it('pasa el precio por m² a precio de placa, a 2 decimales', () => {
    expect(boardPriceFromM2(24_000, 2.75, 1.83)).toBe(120_780);
    expect(boardPriceFromM2(18_877.3, 2.75, 1.83)).toBe(95_000.01);
  });

  it('redondea la mitad hacia arriba', () => {
    expect(pricePerM2FromBoard(2.01, 2, 1)).toBe(1.01);
    expect(boardPriceFromM2(2.675, 1, 1)).toBe(2.68);
  });
});
