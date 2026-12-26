import { Prisma } from '@prisma/client';
import type {
  PurchaseOrderDocument,
  PurchaseOrderGroup,
  PurchaseOrderLine,
} from '@core/purchaseOrder';
import type { FurnitureCatalog } from '@core/types';

type OrderSupplier = { id: string; name: string; phone: string | null; email: string | null };

/** Price of one buy unit (sheet, roll, meter, box, unit or pair), rounded to the cent. */
function unitPrice(line: PurchaseOrderLine, catalog: FurnitureCatalog): Prisma.Decimal {
  let price: Prisma.Decimal;
  if (line.kind === 'board') {
    const board = catalog.boards.find((b) => b.id === line.itemId)!;
    price = new Prisma.Decimal(line.sheet!.lengthM)
      .mul(line.sheet!.widthM)
      .mul(board.pricePerM2);
  } else {
    // A meter, a single unit or a pair bring 1 of the needed unit, so perBuyUnit covers them.
    const base =
      line.kind === 'edge'
        ? catalog.edges.find((e) => e.id === line.itemId)!.pricePerMeter
        : catalog.hardware.find((h) => h.id === line.itemId)!.price;
    price = new Prisma.Decimal(base).mul(line.perBuyUnit);
  }
  return price.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/**
 * Purchase order with its amounts, computed in Decimal: each line is the buy quantity times the
 * rounded unit price, so subtotals and total add up exactly. The groups must come from
 * buildPurchaseOrder with the same catalog and the ids of these suppliers.
 */
export function purchaseOrderDocument(
  groups: readonly PurchaseOrderGroup[],
  catalog: FurnitureCatalog,
  suppliers: readonly OrderSupplier[],
  projectName: string,
  businessName: string,
  furnitureCount: number,
): PurchaseOrderDocument {
  let total = new Prisma.Decimal(0);
  const documentGroups = groups.map(({ supplierId, lines }) => {
    let subtotal = new Prisma.Decimal(0);
    const pricedLines = lines.map((line) => {
      const price = unitPrice(line, catalog);
      const amount = price.mul(line.buyQty);
      subtotal = subtotal.add(amount);
      return { ...line, unitPrice: price.toFixed(2), amount: amount.toFixed(2) };
    });
    total = total.add(subtotal);
    const supplier = suppliers.find((s) => s.id === supplierId);
    return {
      supplier: supplier
        ? { id: supplier.id, name: supplier.name, phone: supplier.phone, email: supplier.email }
        : null,
      lines: pricedLines,
      subtotal: subtotal.toFixed(2),
    };
  });
  return {
    projectName,
    businessName,
    groups: documentGroups,
    total: total.toFixed(2),
    furnitureCount,
  };
}
