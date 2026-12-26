import {
  boardPriceFromM2,
  CATALOG_LIMITS,
  DRILLING_FIELD_LIMITS,
  pricePerM2FromBoard,
} from './catalogLimits';
import { DEFAULT_HINGE_DRILLING, DEFAULT_SLIDE_DRILLING } from './machining';

describe('límites de proveedores y unidades de compra', () => {
  it('rollo, caja, código y datos del proveedor', () => {
    expect(CATALOG_LIMITS.rollLengthM).toEqual({ min: 1, max: 1000 });
    expect(CATALOG_LIMITS.packQty).toEqual({ min: 1, max: 1000 });
    expect(CATALOG_LIMITS.supplierCode).toEqual({ max: 100 });
    expect(CATALOG_LIMITS.supplier).toEqual({
      name: { max: 255 },
      phone: { max: 50 },
      email: { max: 255 },
      notes: { max: 1000 },
    });
  });
});

describe('límites de las medidas de perforación', () => {
  it('diámetros, profundidades, distancias y cantidad de agujeros', () => {
    expect(CATALOG_LIMITS.drilling).toEqual({
      diameterM: { min: 0.002, max: 0.04 },
      depthM: { min: 0.002, max: 0.03 },
      distanceM: { min: 0, max: 0.2 },
      maxHoles: 10,
    });
  });

  it('cada medida del motor tiene su límite', () => {
    expect(Object.keys(DRILLING_FIELD_LIMITS.hinge).sort()).toEqual(
      Object.keys(DEFAULT_HINGE_DRILLING).sort(),
    );
    expect(Object.keys(DRILLING_FIELD_LIMITS.slide).sort()).toEqual(
      Object.keys(DEFAULT_SLIDE_DRILLING).sort(),
    );
    expect(DRILLING_FIELD_LIMITS.hinge.cupDiameterM).toBe('diameterM');
    expect(DRILLING_FIELD_LIMITS.hinge.cupDepthM).toBe('depthM');
    expect(DRILLING_FIELD_LIMITS.slide.holesFromFrontM).toBe('distanceM');
  });
});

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

describe('límites del stock', () => {
  it('placas, unidades, metros y retazos', () => {
    expect(CATALOG_LIMITS.stockSheets).toEqual({ min: 0, max: 99_999 });
    expect(CATALOG_LIMITS.stockQty).toEqual({ min: 0, max: 99_999 });
    expect(CATALOG_LIMITS.stockMeters).toEqual({ min: 0, max: 99_999 });
    expect(CATALOG_LIMITS.offcut).toEqual({ qty: { min: 1, max: 999 }, note: { max: 255 } });
  });
});
