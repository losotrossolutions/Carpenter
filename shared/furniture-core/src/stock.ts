/**
 * Stock del taller en un proyecto (spec 011): con qué stock se arma el plan, qué se descuenta al
 * cortar y qué se devuelve al deshacer. Todo puro: no modifica lo que recibe.
 */
import {
  EPS,
  MIN_REMNANT_SIDE_M,
  type CutLayout,
  type CutLayoutStock,
  type MaterialStock,
} from './cutLayout';
import type { PurchaseOrderGroup, PurchaseOrderLine, PurchaseOrderStock } from './purchaseOrder';
import type { BoardMaterialRef } from './types';

/** Tolerancia (m) para reconocer un sobrante; las cantidades se guardan con estos decimales. */
const TOLERANCE = 1e-6;

/** Stock con el que se arman el plan y el pedido; los ausentes no tienen. */
export type ProjectStock = PurchaseOrderStock & { materials: CutLayoutStock };

/** Retazo con los datos que hacen falta para volver a crearlo. */
export type StockOffcut = MaterialStock['offcuts'][number] & {
  note: string | null;
  sourceProjectId: string | null;
};

export type StockedMaterial = { sheets: number; offcuts: StockOffcut[] };

/** Stock actual del taller. */
export type LiveStock = PurchaseOrderStock & { materials: Record<string, StockedMaterial> };

/** Filas de la base con su stock; se arman igual en la API y en el editor. */
export type StockRows = {
  materials: readonly { id: string; stockSheets: number }[];
  edgeBandings: readonly { id: string; stockMeters: number }[];
  hardware: readonly { id: string; stockQty: number }[];
  offcuts: readonly (StockOffcut & { materialId: string })[];
};

/** Stock actual del taller: están todos los ítems del catálogo, también los que no tienen. */
export function liveStockFromRows(rows: StockRows): LiveStock {
  const materials: Record<string, StockedMaterial> = {};
  for (const m of rows.materials) {
    materials[m.id] = {
      sheets: m.stockSheets ?? 0,
      offcuts: rows.offcuts
        .filter((o) => o.materialId === m.id)
        .map(({ id, lengthM, widthM, qty, note, sourceProjectId }) => ({
          id,
          lengthM,
          widthM,
          qty,
          note,
          sourceProjectId,
        })),
    };
  }
  return {
    materials,
    edges: Object.fromEntries(rows.edgeBandings.map((e) => [e.id, e.stockMeters ?? 0])),
    hardware: Object.fromEntries(rows.hardware.map((h) => [h.id, h.stockQty ?? 0])),
  };
}

export type CreatedOffcut = {
  offcutId: string;
  materialId: string;
  lengthM: number;
  widthM: number;
  qty: number;
};

/**
 * Foto del descuento de un proyecto (`Project.stockConsumption`): `stock`, `edges` y `hardware`
 * tienen solo lo que se usó.
 */
export type StockConsumption = {
  /** Fecha ISO. */
  consumedAt: string;
  stock: Record<string, StockedMaterial>;
  edges: Record<string, number>;
  hardware: Record<string, number>;
  createdOffcuts: CreatedOffcut[];
  /** {@link stockPlanKey} del plan descontado; ausente en los descuentos anteriores a la parte B. */
  planKey?: string;
};

/** Lo que identifica al plan descontado: las placas con sus piezas y lo que lleva el pedido. */
type PlanKeyLayout = {
  groups: readonly Pick<CutLayout['groups'][number], 'materialId' | 'sheets' | 'unplaced'>[];
};
type PlanKeyLine = Pick<PurchaseOrderLine, 'kind' | 'itemId' | 'neededQty'>;

/**
 * Huella de un plan de corte y su pedido. Cambia si cambia una pieza, una placa o la cantidad de un
 * tapacanto o un herraje; no, si se mueve un mueble de lugar.
 */
export function stockPlanKey(layout: PlanKeyLayout, lines: readonly PlanKeyLine[]): string {
  // Los grupos vienen por nombre de tablero: por id, renombrar uno no cambia la huella.
  const sheets = [...layout.groups]
    .sort((a, b) => a.materialId.localeCompare(b.materialId))
    .map((g) => [
      g.materialId,
      g.sheets.map((s) => [
        s.board.lengthM,
        s.board.widthM,
        s.placements.map((p) => [p.ref, p.x, p.y, p.sizeX, p.sizeY]),
      ]),
      g.unplaced.map((u) => u.ref),
    ]);
  const items = lines
    .filter((l) => l.kind !== 'board')
    .map((l) => `${l.kind}:${l.itemId}:${l.neededQty}`)
    .sort();
  // FNV-1a de 32 bits: alcanza para notar un cambio y no guarda el plan entero.
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify([sheets, items])) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Sobrante del plan que se guarda como retazo; `lengthM` es su medida en X. */
export type RemnantToSave = { materialId: string; lengthM: number; widthM: number };

/** Lado (m) desde el que un sobrante se ofrece ya marcado para guardar. */
export const DEFAULT_REMNANT_SIDE_M = 0.3;

export type RemnantChoice = RemnantToSave & {
  /** {@link CutLayout} numera las placas de cada material desde 1. */
  sheetIndex: number;
  checked: boolean;
};

/** Sobrantes del plan para elegir cuáles guardar, por material y placa. */
export function remnantChoices(layout: {
  groups: readonly Pick<CutLayout['groups'][number], 'materialId' | 'sheets'>[];
}): RemnantChoice[] {
  const min = DEFAULT_REMNANT_SIDE_M - TOLERANCE;
  return layout.groups.flatMap(({ materialId, sheets }) =>
    sheets.flatMap(({ index, remnants }) =>
      remnants.map(({ sizeX, sizeY }) => ({
        materialId,
        sheetIndex: index,
        lengthM: clean(sizeX),
        widthM: clean(sizeY),
        checked: sizeX >= min && sizeY >= min,
      })),
    ),
  );
}

/** Cantidades que quedan de lo que se toca; un retazo con 0 se borra. */
export type RemainingStock = PurchaseOrderStock & {
  materials: Record<string, { sheets: number; offcuts: { id: string; qty: number }[] }>;
};

export type StockConsumptionPlan = Pick<StockConsumption, 'stock' | 'edges' | 'hardware'> & {
  remaining: RemainingStock;
  /** Retazos a crear; la API les pone el id. */
  newOffcuts: Omit<CreatedOffcut, 'offcutId'>[];
};

/**
 * Stock actual para deshacer. A diferencia del resto, acá un ítem ausente es un ítem borrado: tiene
 * que estar todo lo que exista, aunque su stock sea 0.
 */
export type CurrentStock = RemainingStock;

export type StockItemRef = {
  /** `material` son sus placas enteras. */
  kind: 'material' | 'edgeBanding' | 'hardware' | 'offcut';
  id: string;
};

export type SkippedStock = StockItemRef & { reason: 'changed' | 'deleted' };

export type StockUndoPlan = {
  /** Cantidades nuevas por id: placas enteras, metros y unidades o pares. */
  sheets: Record<string, number>;
  edges: Record<string, number>;
  hardware: Record<string, number>;
  /** Retazos usados que siguen estando, con su cantidad nueva. */
  updateOffcuts: { id: string; materialId: string; qty: number }[];
  /** Retazos usados que se borraron y se vuelven a crear con el mismo id. */
  createOffcuts: (StockOffcut & { materialId: string })[];
  /** Retazos creados por el descuento que hay que quitar. */
  deleteOffcuts: string[];
  restored: StockItemRef[];
  skipped: SkippedStock[];
};

/** Número sin ruido de coma flotante. */
function clean(n: number): number {
  return Math.round(n / TOLERANCE) / (1 / TOLERANCE);
}

/** El stock del plan de un proyecto: sin `useStock`, vacío; con descuento, la foto. */
export function projectStock(
  useStock: boolean,
  consumption: StockConsumption | null,
  live: ProjectStock,
): ProjectStock {
  if (!useStock) return { materials: {}, edges: {}, hardware: {} };
  if (!consumption) return live;
  const { stock: materials, edges, hardware } = consumption;
  return { materials, edges, hardware };
}

/** Sobrantes elegidos, los iguales juntos; cada uno consume un `remnant` del plan. */
function newOffcutsFrom(
  layout: CutLayout,
  remnantsToSave: readonly RemnantToSave[],
): StockConsumptionPlan['newOffcuts'] | { error: string } {
  const available = new Map(
    layout.groups.map((g) => [g.materialId, g.sheets.flatMap((s) => s.remnants)]),
  );
  const same = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE;
  const out: StockConsumptionPlan['newOffcuts'] = [];
  for (const { materialId, lengthM, widthM } of remnantsToSave) {
    const remnants = available.get(materialId) ?? [];
    const index = remnants.findIndex((r) => same(r.sizeX, lengthM) && same(r.sizeY, widthM));
    if (index < 0) return { error: `Remnant ${lengthM} x ${widthM} is not in the cut layout` };
    remnants.splice(index, 1);
    const row = out.find(
      (o) => o.materialId === materialId && same(o.lengthM, lengthM) && same(o.widthM, widthM),
    );
    if (row) row.qty += 1;
    else out.push({ materialId, lengthM: clean(lengthM), widthM: clean(widthM), qty: 1 });
  }
  return out;
}

/**
 * Qué descontar al cortar: las placas y retazos de `layout` y los metros y unidades que `order`
 * toma del stock, más los retazos a crear con los sobrantes elegidos. `layout` y `order` tienen que
 * estar armados con `liveStock`.
 */
export function stockConsumptionPlan(
  layout: CutLayout,
  order: readonly PurchaseOrderGroup[],
  liveStock: LiveStock,
  remnantsToSave: readonly RemnantToSave[],
): StockConsumptionPlan | { error: string } {
  const newOffcuts = newOffcutsFrom(layout, remnantsToSave);
  if ('error' in newOffcuts) return newOffcuts;

  const plan: StockConsumptionPlan = {
    stock: {},
    edges: {},
    hardware: {},
    remaining: { materials: {}, edges: {}, hardware: {} },
    newOffcuts,
  };

  for (const { materialId, sheets, stockSheetsUsed } of layout.groups) {
    const live = liveStock.materials[materialId];
    if (!live) continue;
    const used = new Map<string, number>();
    for (const { source } of sheets) {
      if (source.kind === 'offcut') used.set(source.offcutId, (used.get(source.offcutId) ?? 0) + 1);
    }
    if (stockSheetsUsed === 0 && used.size === 0) continue;
    const offcuts = [...used].map(([id, qty]) => {
      const offcut = live.offcuts.find((o) => o.id === id)!;
      return { offcut, qty };
    });
    plan.stock[materialId] = {
      sheets: stockSheetsUsed,
      offcuts: offcuts.map(({ offcut, qty }) => ({ ...offcut, qty })),
    };
    plan.remaining.materials[materialId] = {
      sheets: live.sheets - stockSheetsUsed,
      offcuts: offcuts.map(({ offcut, qty }) => ({ id: offcut.id, qty: offcut.qty - qty })),
    };
  }

  for (const line of order.flatMap((g) => g.lines)) {
    if (line.kind === 'board' || line.fromStockQty <= 0) continue;
    const key = line.kind === 'edge' ? 'edges' : 'hardware';
    // Lo tomado va tal cual: redondeado, el pedido armado con la foto podría pedir un rollo más.
    plan[key][line.itemId] = line.fromStockQty;
    plan.remaining[key][line.itemId] = clean(liveStock[key][line.itemId] - line.fromStockQty);
  }
  return plan;
}

/**
 * Qué devolver al deshacer un descuento: suma lo usado (y vuelve a crear los retazos borrados) y
 * quita los retazos creados que siguen con la cantidad que se creó. Lo demás va en `skipped`; un
 * retazo que se pasó a otro tablero cuenta como cambiado.
 */
export function stockUndoPlan(consumption: StockConsumption, current: CurrentStock): StockUndoPlan {
  const plan: StockUndoPlan = {
    sheets: {},
    edges: {},
    hardware: {},
    updateOffcuts: [],
    createOffcuts: [],
    deleteOffcuts: [],
    restored: [],
    skipped: [],
  };
  // El id es único entre todos los tableros: recrear uno que se movió chocaría con él.
  const offcutIds = new Set(
    Object.values(current.materials).flatMap((m) => m.offcuts.map((o) => o.id)),
  );

  for (const [materialId, used] of Object.entries(consumption.stock)) {
    const material = current.materials[materialId];
    if (!material) {
      plan.skipped.push({ kind: 'material', id: materialId, reason: 'deleted' });
      continue;
    }
    if (used.sheets > 0) {
      plan.sheets[materialId] = material.sheets + used.sheets;
      plan.restored.push({ kind: 'material', id: materialId });
    }
    for (const offcut of used.offcuts) {
      const existing = material.offcuts.find((o) => o.id === offcut.id);
      if (existing) {
        const qty = existing.qty + offcut.qty;
        plan.updateOffcuts.push({ id: offcut.id, materialId, qty });
      } else if (offcutIds.has(offcut.id)) {
        plan.skipped.push({ kind: 'offcut', id: offcut.id, reason: 'changed' });
        continue;
      } else {
        plan.createOffcuts.push({ ...offcut, materialId });
      }
      plan.restored.push({ kind: 'offcut', id: offcut.id });
    }
  }

  const items = [
    ['edges', 'edgeBanding'],
    ['hardware', 'hardware'],
  ] as const;
  for (const [key, kind] of items) {
    for (const [id, used] of Object.entries(consumption[key])) {
      if (current[key][id] === undefined) {
        plan.skipped.push({ kind, id, reason: 'deleted' });
      } else {
        plan[key][id] = clean(current[key][id] + used);
        plan.restored.push({ kind, id });
      }
    }
  }

  for (const { offcutId, materialId, qty } of consumption.createdOffcuts) {
    const existing = current.materials[materialId]?.offcuts.find((o) => o.id === offcutId);
    if (existing?.qty === qty) {
      plan.deleteOffcuts.push(offcutId);
      plan.restored.push({ kind: 'offcut', id: offcutId });
    } else {
      const reason = offcutIds.has(offcutId) ? 'changed' : 'deleted';
      plan.skipped.push({ kind: 'offcut', id: offcutId, reason });
    }
  }
  return plan;
}

export type OffcutSizeError = 'too-small' | 'too-long' | 'too-wide';

/**
 * Límites de los lados de un retazo: desde `MIN_REMNANT_SIDE_M` hasta la placa de su tablero.
 * `lengthM` va a lo largo de la veta; con veta, `widthM` no puede pasar el ancho de la placa.
 */
export function offcutSizeError(
  board: Pick<BoardMaterialRef, 'boardLengthM' | 'boardWidthM' | 'hasGrain'>,
  lengthM: number,
  widthM: number,
): OffcutSizeError | null {
  if (Math.min(lengthM, widthM) < MIN_REMNANT_SIDE_M - EPS) return 'too-small';
  if (lengthM > board.boardLengthM + EPS) return 'too-long';
  const maxWidth = board.hasGrain ? board.boardWidthM : board.boardLengthM;
  return widthM > maxWidth + EPS ? 'too-wide' : null;
}
