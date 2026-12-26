import { buildCutList } from './cutList';
import { csvCell, csvText } from './cutListCsv';
import { cutListSummary, groupCutList } from './cutListGroup';
import { EPS, type CutLayout } from './cutLayout';
import { hardwareList, mergeHardwareLists } from './hardware';
import type { FurnitureCatalog, FurnitureModule } from './types';

export type PurchaseBuyUnit = 'sheet' | 'roll' | 'meter' | 'pack' | 'unit' | 'pair';

export type PurchaseOrderLine = {
  kind: 'board' | 'edge' | 'hardware';
  itemId: string;
  name: string;
  supplierCode: string | null;
  /** Lo que hace falta, en la unidad del ítem: placas, metros (sin redondear) o unidades/pares. */
  neededQty: number;
  neededUnit: 'sheet' | 'meter' | 'unit' | 'pair';
  /** Lo que se compra, en `buyUnit`. */
  buyQty: number;
  buyUnit: PurchaseBuyUnit;
  /** Cuánto trae una unidad de compra, en `neededUnit` (placa: 1; rollo: sus metros; caja: packQty). */
  perBuyUnit: number;
  /** Solo tableros: medida de la placa y espesor, en m. */
  sheet?: { lengthM: number; widthM: number; thicknessM: number };
  /** Solo tableros: piezas que no entran en ninguna placa (no se cuentan). */
  unplacedPieces?: number;
};

export type PurchaseOrderGroup = {
  /** `null` = sin proveedor. */
  supplierId: string | null;
  lines: PurchaseOrderLine[];
};

/** Pedido con importes, tal como lo responde la API (strings con 2 decimales). */
export type PurchaseOrderDocument = {
  projectName: string;
  businessName: string;
  groups: {
    supplier: { id: string; name: string; phone: string | null; email: string | null } | null;
    lines: (PurchaseOrderLine & { unitPrice: string; amount: string })[];
    subtotal: string;
  }[];
  total: string;
  /** Muebles del proyecto; con 0, `groups` va vacío. */
  furnitureCount: number;
};

type SourcedLine = { supplierId: string | null | undefined; line: PurchaseOrderLine };

/** Unidades de compra que cubren lo necesario: hacia arriba, sin contar el ruido de coma flotante. */
function unitsFor(needed: number, perBuyUnit: number): number {
  return Math.ceil(needed / perBuyUnit - EPS);
}

/** Placas de cada tablero, en el orden del plan de corte. */
function boardLines(layout: CutLayout, catalog: FurnitureCatalog): SourcedLine[] {
  return layout.groups.flatMap((group) => {
    const board = catalog.boards.find((b) => b.id === group.materialId);
    const sheets = group.sheets.length;
    // Sin placas, el tablero va igual si tiene piezas que no entran (lleva el aviso).
    if (!board || (sheets === 0 && group.unplaced.length === 0)) return [];
    const line: PurchaseOrderLine = {
      kind: 'board',
      itemId: board.id,
      name: board.name,
      supplierCode: board.supplierCode ?? null,
      neededQty: sheets,
      neededUnit: 'sheet',
      buyQty: sheets,
      buyUnit: 'sheet',
      perBuyUnit: 1,
      sheet: { ...group.sheet, thicknessM: group.thicknessM },
      unplacedPieces: group.unplaced.length,
    };
    return [{ supplierId: board.supplierId, line }];
  });
}

/** Metros de cada tapacanto según el despiece, en rollos o metros enteros. */
function edgeLines(
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
): SourcedLine[] {
  const pieces = modules.flatMap((mod) => buildCutList(mod, catalog));
  const { edges } = cutListSummary(groupCutList(pieces, catalog), catalog);
  return edges.flatMap(({ edgeBandingId, meters }) => {
    const edge = catalog.edges.find((e) => e.id === edgeBandingId);
    if (!edge || meters <= 0) return [];
    const roll = edge.rollLengthM ?? null;
    const line: PurchaseOrderLine = {
      kind: 'edge',
      itemId: edge.id,
      name: edge.name,
      supplierCode: edge.supplierCode ?? null,
      neededQty: meters,
      neededUnit: 'meter',
      buyQty: unitsFor(meters, roll ?? 1),
      buyUnit: roll === null ? 'meter' : 'roll',
      perBuyUnit: roll ?? 1,
    };
    return [{ supplierId: edge.supplierId, line }];
  });
}

/** Herrajes de todos los muebles, en cajas o sueltos. */
function hardwareLines(
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
): SourcedLine[] {
  const items = mergeHardwareLists(modules.map((mod) => hardwareList(mod, catalog)));
  return items.flatMap((item) => {
    const ref = catalog.hardware.find((h) => h.id === item.hardwareId);
    if (!ref || item.qty <= 0) return [];
    const pack = ref.packQty ?? null;
    const line: PurchaseOrderLine = {
      kind: 'hardware',
      itemId: ref.id,
      name: ref.name,
      supplierCode: ref.supplierCode ?? null,
      neededQty: item.qty,
      neededUnit: item.unit,
      buyQty: unitsFor(item.qty, pack ?? 1),
      buyUnit: pack === null ? item.unit : 'pack',
      perBuyUnit: pack ?? 1,
    };
    return [{ supplierId: ref.supplierId, line }];
  });
}

/**
 * Lista de compras de un proyecto agrupada por proveedor, en el orden de `supplierOrder` y con los
 * ítems sin proveedor (o con uno que no está en la lista) al final. Dentro de cada grupo: tableros,
 * tapacantos y herrajes.
 */
export function buildPurchaseOrder(
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
  layout: CutLayout,
  supplierOrder: readonly string[] = [],
): PurchaseOrderGroup[] {
  const groups = new Map<string | null, PurchaseOrderLine[]>(
    [...supplierOrder, null].map((id) => [id, []]),
  );
  const sourced = [
    ...boardLines(layout, catalog),
    ...edgeLines(modules, catalog),
    ...hardwareLines(modules, catalog),
  ];
  for (const { supplierId, line } of sourced) {
    (groups.get(supplierId ?? null) ?? groups.get(null)!).push(line);
  }
  return [...groups]
    .filter(([, lines]) => lines.length > 0)
    .map(([supplierId, lines]) => ({ supplierId, lines }));
}

/** Número sin ruido de coma flotante y con coma decimal. */
function decimalComma(n: number): string {
  return String(Math.round(n * 1e4) / 1e4).replace('.', ',');
}

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** Texto de un artículo del mensaje, sin precios ni código. */
function messageItem(line: PurchaseOrderLine): string {
  const { buyQty: qty, name, perBuyUnit } = line;
  switch (line.buyUnit) {
    case 'sheet': {
      const { lengthM, widthM, thicknessM } = line.sheet!;
      const size = [lengthM, widthM, thicknessM].map((m) => Math.round(m * 1000)).join(' × ');
      return `${qty} ${plural(qty, 'placa', 'placas')} ${name} (${size} mm)`;
    }
    case 'roll':
      return `${qty} ${plural(qty, 'rollo', 'rollos')} ${name} (${decimalComma(perBuyUnit)} m)`;
    case 'meter':
      return `${qty} m ${name}`;
    case 'pack': {
      const content =
        line.neededUnit === 'pair' ? plural(perBuyUnit, 'par', 'pares') : 'u.';
      return `${qty} ${plural(qty, 'caja', 'cajas')} ${name} (de ${perBuyUnit} ${content})`;
    }
    case 'pair':
      return `${qty} ${plural(qty, 'par', 'pares')} ${name}`;
    case 'unit':
      return `${qty} u. ${name}`;
  }
}

/**
 * Mensaje en texto plano para un proveedor del documento: qué y cuánto se pide, sin precios.
 * Devuelve `''` si no hay nada que comprarle (todas sus líneas con `buyQty` 0).
 */
export function purchaseOrderMessage(doc: PurchaseOrderDocument, groupIndex: number): string {
  const items = doc.groups[groupIndex].lines
    .filter((line) => line.buyQty > 0)
    .map((line) => {
      const code = line.supplierCode ? ` · cód. ${line.supplierCode}` : '';
      return `- ${messageItem(line)}${code}`;
    });
  if (items.length === 0) return '';
  return [
    `Hola, te paso un pedido de ${doc.businessName} para ${doc.projectName}:`,
    '',
    ...items,
    '',
    'Gracias.',
  ].join('\n');
}

const CSV_COLUMNS: readonly string[] = [
  'Proveedor',
  'Código',
  'Artículo',
  'Necesario',
  'Unidad necesaria',
  'Comprar',
  'Unidad de compra',
  'Precio unitario',
  'Importe',
];

const UNIT_NAMES: Record<PurchaseBuyUnit, string> = {
  sheet: 'placa',
  roll: 'rollo',
  meter: 'm',
  pack: 'caja',
  unit: 'u.',
  pair: 'par',
};

/** CSV del pedido, con las convenciones de `cutListToCsv`: una fila por línea del documento. */
export function purchaseOrderToCsv(
  doc: PurchaseOrderDocument,
  options: { bom?: boolean } = {},
): string {
  const rows = doc.groups.flatMap((group) =>
    group.lines.map((line) =>
      [
        csvText(group.supplier?.name ?? 'Sin proveedor'),
        csvText(line.supplierCode ?? ''),
        csvText(line.name),
        // Las cantidades e importes son numéricos: nunca llevan apóstrofo.
        csvCell(decimalComma(line.neededQty)),
        UNIT_NAMES[line.neededUnit],
        csvCell(decimalComma(line.buyQty)),
        UNIT_NAMES[line.buyUnit],
        csvCell(line.unitPrice.replace('.', ',')),
        csvCell(line.amount.replace('.', ',')),
      ].join(';'),
    ),
  );
  const lines = [CSV_COLUMNS.join(';'), ...rows];
  return `${options.bom === false ? '' : '\uFEFF'}${lines.join('\r\n')}\r\n`;
}
