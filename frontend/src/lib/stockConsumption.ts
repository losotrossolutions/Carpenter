import { purchaseOrderStockTexts } from '@core/purchaseOrder';
import { stockPlanKey, type StockUndoPlan } from '@core/stock';
import { sizeMmText } from '@/lib/cutLayoutBudget';
import { formatStockMeters } from '@/lib/stockEditor';
import type { ProjectCutLayout, PurchaseOrderDocument, StockConsumption } from '@/services/types';

/** Lo que se toma del stock de un artículo. */
export type ConsumptionLine = { key: string; name: string; text: string };

/** Qué se descuenta: placas y retazos de cada tablero, metros de tapacanto y herrajes. */
export function consumptionLines(
  layout: ProjectCutLayout,
  order: PurchaseOrderDocument,
): ConsumptionLine[] {
  const boards = layout.groups.flatMap((group) => {
    const offcuts = new Map<string, number>();
    for (const { source, board } of group.sheets) {
      if (source.kind !== 'offcut') continue;
      const size = sizeMmText(board.lengthM, board.widthM);
      offcuts.set(size, (offcuts.get(size) ?? 0) + 1);
    }
    const sheets = group.stockSheetsUsed;
    const parts = [
      sheets > 0 ? `${sheets} ${sheets === 1 ? 'placa entera' : 'placas enteras'}` : '',
      ...[...offcuts].map(([size, qty]) =>
        qty === 1 ? `1 retazo de ${size} mm` : `${qty} retazos de ${size} mm`,
      ),
    ].filter(Boolean);
    if (parts.length === 0) return [];
    return [{ key: group.materialId, name: group.materialName, text: parts.join(', ') }];
  });
  const items = order.groups
    .flatMap((g) => g.lines)
    .filter((line) => line.kind !== 'board' && line.fromStockQty > 0)
    .map((line) => ({
      key: line.itemId,
      name: line.name,
      text:
        line.kind === 'edge'
          ? `${formatStockMeters(line.fromStockQty)} m`
          : purchaseOrderStockTexts(line).fromStock,
    }));
  return [...boards, ...items];
}

/**
 * Si el plan y el pedido actuales ya no son los descontados. Los descuentos sin `planKey` no se
 * pueden comparar.
 */
export function planChanged(
  consumption: StockConsumption,
  layout: ProjectCutLayout,
  order: PurchaseOrderDocument,
): boolean {
  if (consumption.planKey === undefined) return false;
  const lines = order.groups.flatMap((g) => g.lines);
  return stockPlanKey(layout, lines) !== consumption.planKey;
}

type Named = readonly { id: string; name: string }[];

export type StockNames = { materials: Named; edgeBandings: Named; hardware: Named };

/** Un texto por cada cosa que el deshacer dejó como estaba. */
export function skippedStockTexts(
  skipped: StockUndoPlan['skipped'],
  consumption: StockConsumption,
  names: StockNames,
): string[] {
  const nameOf = (list: Named, id: string, fallback: string) =>
    list.find((item) => item.id === id)?.name ?? fallback;
  const materialName = (id: string) => nameOf(names.materials, id, 'un tablero borrado');

  const offcutText = (id: string, reason: 'changed' | 'deleted') => {
    const created = consumption.createdOffcuts.find((o) => o.offcutId === id);
    if (created) {
      const size = sizeMmText(created.lengthM, created.widthM);
      const what = `Retazo ${size} mm de ${materialName(created.materialId)} (creado al descontar)`;
      return reason === 'deleted'
        ? `${what}: ya no estaba en el stock.`
        : `${what}: cambió desde el descuento y queda como está.`;
    }
    for (const [materialId, used] of Object.entries(consumption.stock)) {
      const offcut = used.offcuts.find((o) => o.id === id);
      if (!offcut) continue;
      const size = sizeMmText(offcut.lengthM, offcut.widthM);
      return `Retazo ${size} mm de ${materialName(materialId)}: cambió de tablero y no se devolvió.`;
    }
    return 'Un retazo cambió desde el descuento y queda como está.';
  };

  return skipped.map(({ kind, id, reason }) => {
    if (kind === 'offcut') return offcutText(id, reason);
    if (kind === 'material') {
      const name = nameOf(names.materials, id, 'Un tablero');
      return `${name}: el tablero se borró; no se devolvieron sus placas ni sus retazos.`;
    }
    const list = kind === 'edgeBanding' ? names.edgeBandings : names.hardware;
    const fallback = kind === 'edgeBanding' ? 'Un tapacanto' : 'Un herraje';
    return `${nameOf(list, id, fallback)}: se borró del catálogo y no se devolvió.`;
  });
}
