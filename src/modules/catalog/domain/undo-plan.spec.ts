import { Prisma } from '@prisma/client';
import { planUndo } from './undo-plan';

const dec = (v: number | string) => new Prisma.Decimal(v);

const CHANGES = [
  { entity: 'material' as const, entityId: 'm1', oldPrice: dec('24000'), newPrice: dec('26880') },
  { entity: 'hardware' as const, entityId: 'h1', oldPrice: dec('1800'), newPrice: dec('2020') },
];

const material = { entity: 'material' as const, entityId: 'm1', name: 'Melamina blanca' };
const hinge = { entity: 'hardware' as const, entityId: 'h1', name: 'Bisagra' };

describe('planUndo', () => {
  it('vuelve al precio anterior lo que sigue con el precio del ajuste', () => {
    const plan = planUndo(CHANGES, [
      { ...material, price: dec('26880.00') },
      { ...hinge, price: dec('2020') },
    ]);

    expect(plan).toEqual({
      restore: [
        { ...material, oldPrice: dec('26880'), newPrice: dec('24000') },
        { ...hinge, oldPrice: dec('2020'), newPrice: dec('1800') },
      ],
      skipped: [],
    });
  });

  it('saltea con "changed" lo que se editó después del ajuste', () => {
    const plan = planUndo(CHANGES, [
      { ...material, price: dec('26880') },
      { ...hinge, price: dec('2100') },
    ]);

    expect(plan.restore.map((c) => c.entityId)).toEqual(['m1']);
    expect(plan.skipped).toEqual([{ ...hinge, reason: 'changed' }]);
  });

  it('saltea con "deleted" lo que ya no existe, sin nombre porque el historial no lo guarda', () => {
    const plan = planUndo(CHANGES, [{ ...hinge, price: dec('2020') }]);

    expect(plan.restore.map((c) => c.entityId)).toEqual(['h1']);
    expect(plan.skipped).toEqual([
      { entity: 'material', entityId: 'm1', name: null, reason: 'deleted' },
    ]);
  });

  it('no confunde ítems de catálogos distintos con el mismo id', () => {
    const plan = planUndo(
      [CHANGES[0]],
      [{ ...hinge, entityId: 'm1', price: dec('26880') }],
    );

    expect(plan.restore).toEqual([]);
    expect(plan.skipped.map((s) => s.reason)).toEqual(['deleted']);
  });
});
