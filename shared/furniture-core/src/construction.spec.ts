import { resolveConstruction, withBackPanel } from './construction';
import { CONSTRUCTION_LIMITS, DEFAULT_CONSTRUCTION } from './types';
import type { FurnitureConstruction } from './types';

describe('resolveConstruction', () => {
  it('sin construction devuelve los valores por defecto en un objeto nuevo', () => {
    const c = resolveConstruction({ hasBackPanel: true });
    expect(c).toEqual(DEFAULT_CONSTRUCTION);
    expect(c).not.toBe(DEFAULT_CONSTRUCTION);
    expect(c.back).not.toBe(DEFAULT_CONSTRUCTION.back);
    expect('materialId' in c.back).toBe(false);
  });

  it('un mueble viejo sin trasera queda sin trasera', () => {
    expect(resolveConstruction({ hasBackPanel: false }).back.type).toBe('none');
  });

  it('rellena un JSON parcial', () => {
    const parcial = { back: { type: 'grooved', materialId: 'hdf' } } as unknown as FurnitureConstruction;
    const c = resolveConstruction({ hasBackPanel: true, construction: parcial });
    expect(c.back).toEqual({ ...DEFAULT_CONSTRUCTION.back, type: 'grooved', materialId: 'hdf' });
    expect(c.shelves).toEqual(DEFAULT_CONSTRUCTION.shelves);
  });

  it('ignora valores no numéricos y tipos inválidos', () => {
    const roto = {
      back: { type: 'raro', thickness: 'x', grooveDepth: NaN, grooveOffset: null, materialId: '' },
      shelves: { frontSetback: Infinity, widthClearance: undefined },
    } as unknown as FurnitureConstruction;
    expect(resolveConstruction({ hasBackPanel: true, construction: roto })).toEqual(
      DEFAULT_CONSTRUCTION,
    );
  });

  it('limita al rango y redondea a 0,1 mm', () => {
    const fuera: FurnitureConstruction = {
      back: { type: 'grooved', thickness: 0.5, grooveDepth: -1, grooveOffset: 0.123456 },
      shelves: { frontSetback: 0.0333333, widthClearance: 9 },
      fronts: { gap: 0.003 },

      drawers: { heightReduction: 0.06 },
    };
    const c = resolveConstruction({ hasBackPanel: true, construction: fuera });
    expect(c.back.thickness).toBe(CONSTRUCTION_LIMITS.backThickness.max);
    expect(c.back.grooveDepth).toBe(CONSTRUCTION_LIMITS.grooveDepth.min);
    expect(c.back.grooveOffset).toBe(CONSTRUCTION_LIMITS.grooveOffset.max);
    expect(c.shelves.frontSetback).toBe(0.0333);
    expect(c.shelves.widthClearance).toBe(CONSTRUCTION_LIMITS.shelfWidthClearance.max);
  });
});

describe('withBackPanel', () => {
  it('devuelve el mismo objeto si ya es coherente', () => {
    expect(withBackPanel(DEFAULT_CONSTRUCTION, true)).toBe(DEFAULT_CONSTRUCTION);
  });

  it('solo cambia el tipo de trasera', () => {
    const sin = withBackPanel(DEFAULT_CONSTRUCTION, false);
    expect(sin.back).toEqual({ ...DEFAULT_CONSTRUCTION.back, type: 'none' });
    expect(sin.shelves).toBe(DEFAULT_CONSTRUCTION.shelves);
    expect(withBackPanel(sin, true)).toEqual(DEFAULT_CONSTRUCTION);
  });
});
