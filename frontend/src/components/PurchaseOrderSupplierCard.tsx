import { Link } from 'react-router-dom';
import {
  purchaseOrderLineTexts,
  purchaseOrderMessage,
  purchaseOrderStockTexts,
  type PurchaseOrderDocument,
} from '@core/purchaseOrder';
import { PurchaseOrderCopyButton } from '@/components/PurchaseOrderCopyButton';
import { formatArs } from '@/lib/formatMoney';

type Props = {
  doc: PurchaseOrderDocument;
  groupIndex: number;
  projectId: string;
  /** Agrega la columna «Del stock» (proyecto que usa el stock del taller). */
  showStock: boolean;
};

const COLUMNS = ['Código', 'Artículo', 'Necesario', 'Comprar', 'Sobra', 'Precio unit.', 'Importe'];
const STOCK_COLUMNS = [...COLUMNS.slice(0, 3), 'Del stock', ...COLUMNS.slice(3)];

/** El mail no puede agregar parámetros al `mailto:` (`?`, `&`). */
function mailtoHref(email: string): string {
  return `mailto:${encodeURIComponent(email).replace(/%40/g, '@')}`;
}

function unplacedText(count: number): string {
  return count === 1
    ? '1 pieza no entra en la placa y no se cuenta.'
    : `${count} piezas no entran en la placa y no se cuentan.`;
}

/** Lo que se le pide a un proveedor: contacto, líneas con importes y subtotal. */
export function PurchaseOrderSupplierCard({ doc, groupIndex, projectId, showStock }: Props) {
  const columns = showStock ? STOCK_COLUMNS : COLUMNS;
  const { supplier, lines, subtotal } = doc.groups[groupIndex];
  const name = supplier?.name ?? 'Sin proveedor';
  const message = purchaseOrderMessage(doc, groupIndex);
  const th = 'border border-black bg-gray-100 px-1 py-0.5 text-left';
  const td = 'border border-black px-1 py-0.5 align-top';
  const num = `${td} text-right whitespace-nowrap`;

  return (
    <section className="purchaseorder-card mb-6" data-purchaseorder-card>
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">{name}</h2>
          {supplier?.phone ? <p className="text-xs">Teléfono: {supplier.phone}</p> : null}
          {supplier?.email ? (
            <p className="text-xs">
              Mail:{' '}
              <a href={mailtoHref(supplier.email)} className="text-accent underline">
                {supplier.email}
              </a>
            </p>
          ) : null}
        </div>
        {message ? <PurchaseOrderCopyButton message={message} supplierName={name} /> : null}
      </div>
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse text-[9pt]">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c} className={th}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => {
              const texts = purchaseOrderLineTexts(line);
              const stock = showStock ? purchaseOrderStockTexts(line) : null;
              return (
                <tr key={`${line.kind}:${line.itemId}`}>
                  <td className={td}>{line.supplierCode ?? ''}</td>
                  <td className={td}>
                    {texts.article}
                    {line.unplacedPieces ? (
                      <p className="mt-0.5 text-red-700 print:text-black" data-purchaseorder-unplaced>
                        {unplacedText(line.unplacedPieces)}{' '}
                        <Link to={`/project/${projectId}/corte`} className="underline">
                          Ver plan de corte
                        </Link>
                      </p>
                    ) : null}
                  </td>
                  <td className={td}>{stock ? stock.needed : texts.needed}</td>
                  {stock ? <td className={td}>{stock.fromStock}</td> : null}
                  <td className={td}>{texts.buy}</td>
                  <td className={td}>{texts.surplus}</td>
                  <td className={num}>{formatArs(Number(line.unitPrice))}</td>
                  <td className={num}>{formatArs(Number(line.amount))}</td>
                </tr>
              );
            })}
            {/* Va en el cuerpo: en un `tfoot` se repetiría en cada hoja. */}
            <tr className="font-semibold">
              <td className={td} colSpan={columns.length - 1}>
                Subtotal
              </td>
              <td className={num}>{formatArs(Number(subtotal))}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
