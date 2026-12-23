import { Prisma } from '@prisma/client';
import { adjustPrice, computeAdjustmentChanges } from './price-adjustment';

const dec = (v: number | string) => new Prisma.Decimal(v);

describe('adjustPrice', () => {
  it.each([
    // [precio, porcentaje, paso, esperado]
    ['24000', 12, 100, '26900.00'],
    ['24000', 12, 1, '26880.00'],
    ['1800', 12, 10, '2020.00'],
    ['1200', 12, 10, '1340.00'],
    ['450', 12, 10, '500.00'],
    ['1250', 2, 10, '1280.00'],
    ['27000', -10, 100, '24300.00'],
    ['10.25', 10, 0.01, '11.28'],
    ['24000', 12.5, 0.01, '27000.00'],
  ])('%s con %s %% y paso %s da %s', (price, percent, step, expected) => {
    expect(adjustPrice(dec(price), percent, step).toFixed(2)).toBe(expected);
  });

  it('redondea la mitad hacia arriba en cada paso', () => {
    expect(adjustPrice(dec('0.10'), 5, 0.01).toFixed(2)).toBe('0.11');
    expect(adjustPrice(dec('250'), 1, 1).toFixed(2)).toBe('253.00');
    expect(adjustPrice(dec('1250'), 2, 10).toFixed(2)).toBe('1280.00');
    expect(adjustPrice(dec('1000'), 5, 100).toFixed(2)).toBe('1100.00');
  });

  it('nunca baja de 0,01', () => {
    expect(adjustPrice(dec('0.04'), -90, 1).toFixed(2)).toBe('0.01');
  });

  it('acepta porcentaje y paso en Decimal', () => {
    expect(adjustPrice(dec('24000'), dec('12'), dec('100')).toFixed(2)).toBe('26900.00');
  });
});

describe('computeAdjustmentChanges', () => {
  it('devuelve precio anterior y nuevo conservando los datos del ítem', () => {
    const [change] = computeAdjustmentChanges(
      [{ entity: 'material', entityId: 'm1', name: 'Melamina blanca', price: dec('24000') }],
      12,
      100,
    );

    expect(change).toMatchObject({
      entity: 'material',
      entityId: 'm1',
      name: 'Melamina blanca',
    });
    expect(change.oldPrice.toFixed(2)).toBe('24000.00');
    expect(change.newPrice.toFixed(2)).toBe('26900.00');
  });

  it('omite los ítems cuyo precio no cambia', () => {
    const changes = computeAdjustmentChanges(
      [
        { entity: 'hardware', entityId: 'h1', name: 'Bisagra', price: dec('450') },
        { entity: 'hardware', entityId: 'h2', name: 'Corredera', price: dec('9000') },
      ],
      1,
      10,
    );

    expect(changes.map((c) => c.entityId)).toEqual(['h2']);
  });
});
