import { Fragment } from 'react';
import { CatalogCell } from '@/components/CatalogCell';
import { StockOffcutList } from '@/components/StockOffcutList';
import { formatSettingMm } from '@/lib/cutLayoutSettings';
import { parseStockSheets } from '@/lib/stockEditor';
import { useAppStore } from '@/store/useAppStore';

/** Placas enteras y retazos de cada tablero, en el orden de la API. */
export function StockBoardsTable() {
  const materials = useAppStore((s) => s.materials);
  const update = useAppStore((s) => s.updateMaterial);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-surface-border text-xs uppercase text-ink-muted">
            <th className="px-2 py-2 font-medium">Tablero</th>
            <th className="px-2 py-2 font-medium">Placa largo × ancho (mm)</th>
            <th className="px-2 py-2 font-medium">Placas enteras</th>
          </tr>
        </thead>
        <tbody>
          {materials.map((m) => (
            <Fragment key={m.id}>
              <tr className="align-top">
                <td className="px-2 py-2 font-medium text-ink">{m.name}</td>
                <td className="px-2 py-2 text-ink-muted">
                  {formatSettingMm(m.boardWidth)} × {formatSettingMm(m.boardHeight)}
                </td>
                <td className="px-2 py-1">
                  <CatalogCell
                    key={`${m.id}:stockSheets`}
                    label={`Placas enteras de ${m.name}`}
                    value={String(m.stockSheets)}
                    parse={parseStockSheets}
                    onSave={(stockSheets) => update(m.id, { stockSheets })}
                  />
                </td>
              </tr>
              <tr className="border-b border-surface-border">
                <td colSpan={3} className="pb-3 pl-6">
                  <StockOffcutList material={m} />
                </td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
