import { CatalogCell } from '@/components/CatalogCell';
import { formatStockMeters, parseStockMeters } from '@/lib/stockEditor';
import { useAppStore } from '@/store/useAppStore';

/** Metros en stock de cada tapacanto, en el orden de la API. */
export function StockEdgesTable() {
  const edgeBandings = useAppStore((s) => s.edgeBandings);
  const update = useAppStore((s) => s.updateEdgeBanding);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-surface-border text-xs uppercase text-ink-muted">
            <th className="px-2 py-2 font-medium">Tapacanto</th>
            <th className="px-2 py-2 font-medium">Metros en stock</th>
          </tr>
        </thead>
        <tbody>
          {edgeBandings.map((e) => (
            <tr key={e.id} className="border-b border-surface-border align-top">
              <td className="px-2 py-2 text-ink">{e.name}</td>
              <td className="px-2 py-1">
                <CatalogCell
                  key={`${e.id}:stockMeters`}
                  label={`Metros en stock de ${e.name}`}
                  className="w-32"
                  value={formatStockMeters(e.stockMeters)}
                  parse={parseStockMeters}
                  onSave={(stockMeters) => update(e.id, { stockMeters })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
