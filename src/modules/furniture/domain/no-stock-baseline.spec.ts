import { createHash } from 'node:crypto';
import { buildCutLayout, DEFAULT_CUT_LAYOUT_SETTINGS } from '@core/cutLayout';
import { buildPieceLabels } from '@core/labels';
import { buildPurchaseOrder } from '@core/purchaseOrder';
import {
  HERRAJES,
  MADERERA,
  ORDER_CATALOG,
  referenceModules,
  SUPPLIER_ORDER,
} from '@core/purchaseOrder.fixture';
import { buildCncExport } from './cnc-export';
import { purchaseOrderDocument } from './purchase-order-amounts';

/** Claves que agrega la spec 011: se quitan antes del hash, así la línea base no cambia. */
const NEW_KEYS = new Set([
  'board',
  'source',
  'newSheets',
  'stockSheetsUsed',
  'offcutsUsed',
  'sheetKind',
  'fromStockQty',
]);

/** JSON con las claves ordenadas y sin las nuevas. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return v;
    return Object.fromEntries(
      Object.entries(v)
        .filter(([key]) => !NEW_KEYS.has(key))
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    );
  });
}

const sha256 = (value: unknown) => createHash('sha256').update(canonical(value)).digest('hex');

const SUPPLIERS = [
  { id: HERRAJES, name: 'Herrajes Norte', phone: '11 5555-0000', email: null },
  { id: MADERERA, name: 'Maderera Sur', phone: null, email: 'ventas@sur.example' },
];

describe('línea base sin stock', () => {
  it('sin stock, plan, etiquetas, CNC y pedido salen como antes de la feature', () => {
    const modules = referenceModules();
    const layout = buildCutLayout(modules, ORDER_CATALOG, DEFAULT_CUT_LAYOUT_SETTINGS);
    const labels = buildPieceLabels(modules, ORDER_CATALOG, layout);
    // Los archivos sin comprimir: el ZIP lleva la fecha.
    const cnc = buildCncExport('Cocina', modules, ORDER_CATALOG, layout);
    const order = purchaseOrderDocument(
      buildPurchaseOrder(modules, ORDER_CATALOG, layout, SUPPLIER_ORDER),
      ORDER_CATALOG,
      SUPPLIERS,
      'Cocina',
      'Taller',
      modules.length,
    );

    // Calculados con el código de develop, antes de tocar el motor.
    expect({
      plan: sha256(layout),
      etiquetas: sha256(labels),
      cnc: sha256(cnc),
      pedido: sha256(order),
    }).toEqual({
      plan: 'bc8aac277e3d8c082c185bc26ede8dbf82159662494962a0ba6f4bcff0a8bd33',
      etiquetas: '08bc7b34ed79370f7077c182c56a10ac69da09b4c1d9d862fcaa9d9fe2ccc5e9',
      cnc: '87a095049b25c35f961ed6b87b5c4d9db8d196e7a38197bb40c6625e76b997c9',
      pedido: 'e762d289ea7fb36b62b92acac7cbc1961dbd007994ed33cca3e6dd7b4c7090e4',
    });
  });
});
