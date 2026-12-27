import { fnv1aHex } from './hash';
import {
  allowedTransitions,
  dueState,
  furnitureKey,
  isFinalStatus,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  PRODUCTION_LIMITS,
  PRODUCTION_STATUS_LABELS,
  PRODUCTION_STATUSES,
  type ProductionStatus,
} from './production';
import { bajo, muebleA, muebleB } from './referenceCabinet.fixture';
import type { FurnitureModule } from './types';

describe('etapas y medios de pago', () => {
  it('son los de la spec, con sus etiquetas', () => {
    expect(PRODUCTION_STATUSES).toEqual([
      'confirmed',
      'cutting',
      'assembly',
      'ready',
      'delivered',
      'cancelled',
    ]);
    expect(PRODUCTION_STATUS_LABELS).toEqual({
      confirmed: 'Confirmada',
      cutting: 'En corte',
      assembly: 'En armado',
      ready: 'Lista para entregar',
      delivered: 'Entregada',
      cancelled: 'Cancelada',
    });
    expect(PAYMENT_METHODS).toEqual(['cash', 'transfer', 'card', 'other']);
    expect(PAYMENT_METHOD_LABELS).toEqual({
      cash: 'Efectivo',
      transfer: 'Transferencia',
      card: 'Tarjeta',
      other: 'Otro',
    });
    expect(PRODUCTION_LIMITS).toEqual({
      note: { max: 1000 },
      payment: { min: 0.01, max: 999_999_999.99 },
      soonDays: 3,
    });
  });
});

describe('allowedTransitions', () => {
  it.each<[ProductionStatus, ProductionStatus[]]>([
    ['confirmed', ['cutting', 'assembly', 'ready', 'delivered', 'cancelled']],
    ['cutting', ['assembly', 'ready', 'delivered', 'confirmed', 'cancelled']],
    ['assembly', ['ready', 'delivered', 'cutting', 'cancelled']],
    ['ready', ['delivered', 'assembly', 'cancelled']],
    ['delivered', []],
    ['cancelled', []],
  ])('desde %s', (from, expected) => {
    expect(allowedTransitions(from)).toEqual(expected);
  });

  it('solo entregada y cancelada son finales', () => {
    expect(PRODUCTION_STATUSES.filter(isFinalStatus)).toEqual(['delivered', 'cancelled']);
  });
});

describe('dueState', () => {
  it.each([
    ['2027-01-16', 'overdue'],
    ['2027-01-15', 'soon'],
    ['2027-01-12', 'soon'],
    ['2027-01-11', 'ok'],
  ])('con entrega 2027-01-15 y hoy %s da %s', (today, expected) => {
    expect(dueState('2027-01-15', 'cutting', today)).toBe(expected);
  });

  it('cuenta los días al cambiar de mes y de año', () => {
    expect(dueState('2027-03-02', 'ready', '2027-02-27')).toBe('soon');
    expect(dueState('2027-03-02', 'ready', '2027-02-26')).toBe('ok');
    expect(dueState('2027-01-02', 'ready', '2026-12-30')).toBe('soon');
  });

  it.each(['delivered', 'cancelled'] as const)('%s está cerrada con cualquier fecha', (status) => {
    for (const today of ['2027-01-11', '2027-01-15', '2027-01-16']) {
      expect(dueState('2027-01-15', status, today)).toBe('closed');
    }
  });
});

describe('furnitureKey', () => {
  const modules = [bajo(), muebleA(), muebleB()];
  const original = furnitureKey(modules);
  /** La huella con el primer mueble cambiado por `change`. */
  const con = (change: (m: FurnitureModule) => void) => {
    const copy: FurnitureModule[] = JSON.parse(JSON.stringify(modules));
    change(copy[0]);
    return furnitureKey(copy);
  };
  /** El mismo valor con las claves de cada objeto al revés, como puede volver de la base. */
  const alReves = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(alReves);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(
      Object.entries(value)
        .reverse()
        .map(([k, v]) => [k, alReves(v)]),
    );
  };

  it('son 8 dígitos hexadecimales del FNV-1a de 32 bits', () => {
    expect(original).toMatch(/^[0-9a-f]{8}$/);
    expect(fnv1aHex('')).toBe('811c9dc5');
    expect(fnv1aHex('a')).toBe('e40c292c');
  });

  it('no cambia al mover, reordenar, renombrar o pintar muebles', () => {
    expect(
      con((m) => {
        m.posX += 1;
        m.posZ -= 2;
        m.name = 'Otro nombre';
        m.frameColor = '#000000';
      }),
    ).toBe(original);
    expect(furnitureKey([...modules].reverse())).toBe(original);
    expect(furnitureKey(alReves(modules) as FurnitureModule[])).toBe(original);
  });

  it.each<[string, (m: FurnitureModule) => void]>([
    ['el ancho', (m) => (m.width = 0.7)],
    ['el alto', (m) => (m.height = 0.9)],
    ['la profundidad', (m) => (m.depth = 0.55)],
    ['el espesor', (m) => (m.thickness = 0.015)],
    ['los vanos', (m) => (m.compartments[0].width = 0.2)],
    ['las baldas', (m) => m.compartments[0].sections.push({ id: 'nueva', height: 0.1 })],
    ['los frentes', (m) => (m.fronts = {})],
    ['los materiales', (m) => (m.materialConfig!.defaultMaterialId = 'hdf')],
    ['la construcción', (m) => (m.construction!.back.type = 'nailed')],
    ['los cantos', (m) => (m.edgeConfig!.defaultEdgeBandingId = null)],
    ['los herrajes', (m) => (m.hardwareConfig!.handleId = 'otra')],
  ])('cambia al cambiar %s', (_, change) => {
    expect(con(change)).not.toBe(original);
  });

  it('cambia al agregar o quitar un mueble', () => {
    expect(furnitureKey(modules.slice(0, 2))).not.toBe(original);
    expect(furnitureKey([...modules, bajo('otro')])).not.toBe(original);
  });
});
