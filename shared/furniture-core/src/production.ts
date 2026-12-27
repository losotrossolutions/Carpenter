/**
 * Órdenes de producción (spec 012): etapas, medios de pago, vencimiento y huella de los muebles.
 * Todo puro, así la API y la UI habilitan lo mismo.
 */
import { fnv1aHex } from './hash';
import type { FurnitureModule } from './types';

export const PRODUCTION_STATUSES = [
  'confirmed',
  'cutting',
  'assembly',
  'ready',
  'delivered',
  'cancelled',
] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

export const PRODUCTION_STATUS_LABELS: Record<ProductionStatus, string> = {
  confirmed: 'Confirmada',
  cutting: 'En corte',
  assembly: 'En armado',
  ready: 'Lista para entregar',
  delivered: 'Entregada',
  cancelled: 'Cancelada',
};

export const PAYMENT_METHODS = ['cash', 'transfer', 'card', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
  other: 'Otro',
};

export const PRODUCTION_LIMITS = {
  note: { max: 1000 },
  payment: { min: 0.01, max: 999_999_999.99 },
  /** Días hasta la entrega para "vence pronto". */
  soonDays: 3,
} as const;

/** `closed`: entregada o cancelada. */
export type DueState = 'overdue' | 'soon' | 'ok' | 'closed';

const DAY_MS = 86_400_000;

export function isFinalStatus(status: ProductionStatus): boolean {
  return status === 'delivered' || status === 'cancelled';
}

/**
 * Etapas a las que se puede pasar desde `from`: las posteriores hasta `delivered`, la inmediata
 * anterior y `cancelled`. Desde una final, ninguna.
 */
export function allowedTransitions(from: ProductionStatus): ProductionStatus[] {
  if (isFinalStatus(from)) return [];
  const index = PRODUCTION_STATUSES.indexOf(from);
  const later = PRODUCTION_STATUSES.slice(index + 1, PRODUCTION_STATUSES.indexOf('delivered') + 1);
  const previous = index > 0 ? [PRODUCTION_STATUSES[index - 1]] : [];
  return [...later, ...previous, 'cancelled'];
}

/** Fechas `YYYY-MM-DD`: se leen en UTC, así los días entre ellas son enteros. */
export function dueState(dueDate: string, status: ProductionStatus, today: string): DueState {
  if (isFinalStatus(status)) return 'closed';
  const days = (Date.parse(dueDate) - Date.parse(today)) / DAY_MS;
  if (days < 0) return 'overdue';
  return days <= PRODUCTION_LIMITS.soonDays ? 'soon' : 'ok';
}

/** Copia con las claves de cada objeto ordenadas: la base no conserva el orden del `Json`. */
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, v]) => [key, sortKeys(v)]),
  );
}

/**
 * Huella de los muebles (medidas, vanos, frentes, materiales, construcción, cantos y herrajes; no
 * el nombre, el color ni la posición). No depende del orden en que vienen.
 */
export function furnitureKey(modules: readonly FurnitureModule[]): string {
  const relevant = [...modules]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((m) => ({
      id: m.id,
      type: m.type,
      width: m.width,
      height: m.height,
      depth: m.depth,
      thickness: m.thickness,
      compartments: m.compartments,
      fronts: m.fronts,
      materialConfig: m.materialConfig,
      construction: m.construction,
      edgeConfig: m.edgeConfig,
      hardwareConfig: m.hardwareConfig,
    }));
  return fnv1aHex(JSON.stringify(sortKeys(relevant)));
}
