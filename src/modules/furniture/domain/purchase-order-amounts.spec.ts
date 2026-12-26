import { buildCutLayout, DEFAULT_CUT_LAYOUT_SETTINGS, guillotineLayout } from '@core/cutLayout';
import { buildPurchaseOrder } from '@core/purchaseOrder';
import type { PurchaseOrderDocument } from '@core/purchaseOrder';
import {
  HERRAJES,
  MADERERA,
  ORDER_CATALOG,
  referenceModules,
  SUPPLIER_ORDER,
} from '@core/purchaseOrder.fixture';
import type { FurnitureCatalog } from '@core/types';
import { purchaseOrderDocument } from './purchase-order-amounts';

const SUPPLIERS = [
  { id: HERRAJES, name: 'Herrajes Norte', phone: '11 5555-0000', email: null, notes: 'x' },
  { id: MADERERA, name: 'Maderera Sur', phone: null, email: 'ventas@sur.example', notes: null },
];

function documento(catalog: FurnitureCatalog = ORDER_CATALOG): PurchaseOrderDocument {
  const modules = referenceModules();
  const layout = buildCutLayout(modules, catalog, DEFAULT_CUT_LAYOUT_SETTINGS);
  const groups = buildPurchaseOrder(modules, catalog, layout, SUPPLIER_ORDER);
  return purchaseOrderDocument(groups, catalog, SUPPLIERS, 'Cocina', 'Taller', modules.length);
}

const linea = (doc: PurchaseOrderDocument, itemId: string) =>
  doc.groups.flatMap((g) => g.lines).find((l) => l.itemId === itemId)!;

describe('purchaseOrderDocument', () => {
  it('da los importes del proyecto de referencia', () => {
    const doc = documento();
    expect(doc.projectName).toBe('Cocina');
    expect(doc.businessName).toBe('Taller');
    expect(doc.furnitureCount).toBe(3);
    expect(linea(doc, 'hdf')).toMatchObject({ unitPrice: '42822.00', amount: '42822.00' });
    expect(linea(doc, 'mel')).toMatchObject({ unitPrice: '120780.00', amount: '362340.00' });
    expect(linea(doc, 'pvc2')).toMatchObject({ unitPrice: '60000.00', amount: '60000.00' });
    expect(linea(doc, 'bisagra')).toMatchObject({ unitPrice: '18000.00', amount: '18000.00' });
    expect(linea(doc, 'corredera-500')).toMatchObject({ unitPrice: '9500.00', amount: '28500.00' });
    expect(linea(doc, 'manija')).toMatchObject({ unitPrice: '2500.00', amount: '15000.00' });
    expect(doc.groups.map((g) => g.subtotal)).toEqual(['46500.00', '465162.00', '15000.00']);
    expect(doc.total).toBe('526662.00');
  });

  it('con stock cobra solo lo que se compra (caso de referencia de la spec 011)', () => {
    const modules = referenceModules();
    const layout = buildCutLayout(
      modules,
      ORDER_CATALOG,
      DEFAULT_CUT_LAYOUT_SETTINGS,
      guillotineLayout,
      {
        mel: {
          sheets: 1,
          offcuts: [
            { id: 'r-chico', lengthM: 0.9, widthM: 0.6, qty: 2 },
            { id: 'r-grande', lengthM: 1.2, widthM: 0.8, qty: 1 },
          ],
        },
      },
    );
    const groups = buildPurchaseOrder(modules, ORDER_CATALOG, layout, SUPPLIER_ORDER, {
      edges: { pvc2: 40 },
      hardware: { bisagra: 5, 'corredera-500': 1 },
    });
    const doc = purchaseOrderDocument(groups, ORDER_CATALOG, SUPPLIERS, 'Cocina', 'Taller', 3);
    expect(linea(doc, 'hdf')).toMatchObject({ unitPrice: '42822.00', amount: '42822.00' });
    expect(linea(doc, 'mel')).toMatchObject({ unitPrice: '120780.00', amount: '120780.00' });
    expect(linea(doc, 'pvc2')).toMatchObject({ buyQty: 0, amount: '0.00' });
    expect(linea(doc, 'bisagra')).toMatchObject({ amount: '18000.00' });
    expect(linea(doc, 'corredera-500')).toMatchObject({ unitPrice: '9500.00', amount: '19000.00' });
    expect(linea(doc, 'manija')).toMatchObject({ amount: '15000.00' });
    // Herrajes Norte, Maderera Sur y sin proveedor.
    expect(doc.groups.map((g) => g.subtotal)).toEqual(['37000.00', '163602.00', '15000.00']);
    expect(doc.total).toBe('215602.00');
  });

  it('pone los datos del proveedor sin las notas y null en el grupo sin proveedor', () => {
    expect(documento().groups.map((g) => g.supplier)).toEqual([
      { id: HERRAJES, name: 'Herrajes Norte', phone: '11 5555-0000', email: null },
      { id: MADERERA, name: 'Maderera Sur', phone: null, email: 'ventas@sur.example' },
      null,
    ]);
  });

  it('redondea el precio de la placa al centavo antes de multiplicar', () => {
    const doc = documento({
      ...ORDER_CATALOG,
      boards: ORDER_CATALOG.boards.map((b) => (b.id === 'mel' ? { ...b, pricePerM2: 10.01 } : b)),
    });
    // 2,75 × 1,83 × 10,01 = 50,375325: tres placas son 151,14 y no 151,13.
    expect(linea(doc, 'mel')).toMatchObject({ unitPrice: '50.38', amount: '151.14' });
  });

  it('sin rollo ni caja usa el precio por metro y por unidad', () => {
    const doc = documento({
      ...ORDER_CATALOG,
      edges: ORDER_CATALOG.edges.map((e) => ({ ...e, rollLengthM: null })),
      hardware: ORDER_CATALOG.hardware.map((h) => ({ ...h, packQty: null })),
    });
    expect(linea(doc, 'pvc2')).toMatchObject({ unitPrice: '1200.00', amount: '39600.00' });
    expect(linea(doc, 'bisagra')).toMatchObject({ unitPrice: '1800.00', amount: '14400.00' });
  });

  it('sin muebles no hay grupos y el total es 0.00', () => {
    expect(purchaseOrderDocument([], ORDER_CATALOG, SUPPLIERS, 'Vacío', 'Taller', 0)).toEqual({
      projectName: 'Vacío',
      businessName: 'Taller',
      groups: [],
      total: '0.00',
      furnitureCount: 0,
    });
  });
});
