import { Fragment } from 'react';
import { CatalogCell } from '@/components/CatalogCell';
import { groupHardware } from '@/lib/catalogEditor';
import { parseStockQty } from '@/lib/stockEditor';
import { useAppStore } from '@/store/useAppStore';

/** Cantidad en stock de cada herraje, en su unidad de venta. */
export function StockHardwareTable() {
  const hardware = useAppStore((s) => s.hardware);
  const update = useAppStore((s) => s.updateHardware);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-surface-border text-xs uppercase text-ink-muted">
            <th className="px-2 py-2 font-medium">Herraje</th>
            <th className="px-2 py-2 font-medium">Cantidad en stock</th>
          </tr>
        </thead>
        <tbody>
          {groupHardware(hardware).map((group) => (
            <Fragment key={group.key}>
              <tr>
                <th colSpan={2} className="bg-surface px-2 py-1 text-ink">
                  {group.label}
                </th>
              </tr>
              {group.items.map((h) => (
                <tr key={h.id} className="border-b border-surface-border align-top">
                  <td className="px-2 py-2 text-ink">{h.name}</td>
                  <td className="px-2 py-1">
                    <div className="flex items-start gap-2">
                      <CatalogCell
                        key={`${h.id}:stockQty`}
                        label={`Cantidad en stock de ${h.name}`}
                        value={String(h.stockQty)}
                        parse={parseStockQty}
                        onSave={(stockQty) => update(h.id, { stockQty })}
                      />
                      <span className="pt-1 text-ink-muted">
                        {h.unit === 'pair' ? 'pares' : 'u.'}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
