import { Prisma } from '@prisma/client';
import { sheetsCost } from './sheets-cost';

const SHEET = { lengthM: 2.75, widthM: 1.83 };

describe('sheetsCost', () => {
  it('una placa de 2,75 x 1,83 a 24000 cuesta 120780.00', () => {
    expect(sheetsCost(1, SHEET, 24_000)).toBe('120780.00');
    expect(sheetsCost(1, SHEET, new Prisma.Decimal('24000.00'))).toBe('120780.00');
  });

  it('multiplica por la cantidad de placas', () => {
    expect(sheetsCost(3, SHEET, 24_000)).toBe('362340.00');
  });

  it('sin placas cuesta 0.00', () => {
    expect(sheetsCost(0, SHEET, 24_000)).toBe('0.00');
  });

  it('redondea una sola vez al final con precios con centavos', () => {
    // 5,0325 m² × 24000,07 = 120.780,352275 → 120780.35
    expect(sheetsCost(1, SHEET, '24000.07')).toBe('120780.35');
    // 3 × 120.780,352275 = 362.341,056825 → 362341.06 (redondear por placa daría 362341.05)
    expect(sheetsCost(3, SHEET, '24000.07')).toBe('362341.06');
  });
});
