import { Button } from '@/components/Button';
import { CatalogCell } from '@/components/CatalogCell';
import { CatalogDeleteButton } from '@/components/CatalogDeleteButton';
import { CatalogDraftField } from '@/components/CatalogDraftField';
import { useDraftRow } from '@/hooks/useDraftRow';
import { materialsToBoardCatalog } from '@/lib/boardCatalog';
import { formatSettingMm } from '@/lib/cutLayoutSettings';
import {
  offcutDeleteText,
  offcutPayload,
  parseOffcutNote,
  parseOffcutQty,
  parseOffcutSide,
  type OffcutDraft,
} from '@/lib/stockEditor';
import type { Material } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

const EMPTY: OffcutDraft = { lengthMm: '', widthMm: '', qty: '', note: '' };

/** Retazos de un tablero, en el orden de la API (por área). */
export function StockOffcutList({ material }: { material: Material }) {
  const offcuts = useAppStore((s) => s.offcuts).filter((o) => o.materialId === material.id);
  const create = useAppStore((s) => s.createOffcut);
  const update = useAppStore((s) => s.updateOffcut);
  const remove = useAppStore((s) => s.deleteOffcut);
  const board = materialsToBoardCatalog([material])[0];
  const row = useDraftRow(EMPTY, (d) => offcutPayload(d, material.id, board), create);
  const { draft, errors } = row;

  return (
    <div className="space-y-2">
      {offcuts.length > 0 || draft ? (
        <table className="text-left text-sm">
          <thead>
            <tr className="text-xs text-ink-muted">
              <th className="px-2 py-1 font-medium">Retazo: largo × ancho (mm)</th>
              <th className="px-2 py-1 font-medium">Cantidad</th>
              <th className="px-2 py-1 font-medium">Nota</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {offcuts.map((o) => (
              <tr key={o.id} className="align-top">
                <td className="px-2 py-1">
                  <div className="flex items-start gap-1">
                    <CatalogCell
                      key={`${o.id}:length`}
                      label="Largo del retazo (mm)"
                      className="w-20"
                      value={formatSettingMm(o.lengthM)}
                      parse={(t) => parseOffcutSide(t, 'lengthM', o, board)}
                      onSave={(lengthM) => update(o.id, { lengthM })}
                    />
                    <span className="pt-1 text-ink-muted">×</span>
                    <CatalogCell
                      key={`${o.id}:width`}
                      label="Ancho del retazo (mm)"
                      className="w-20"
                      value={formatSettingMm(o.widthM)}
                      parse={(t) => parseOffcutSide(t, 'widthM', o, board)}
                      onSave={(widthM) => update(o.id, { widthM })}
                    />
                  </div>
                </td>
                <td className="px-2 py-1">
                  <CatalogCell
                    key={`${o.id}:qty`}
                    label="Cantidad de retazos"
                    className="w-20"
                    value={String(o.qty)}
                    parse={parseOffcutQty}
                    onSave={(qty) => update(o.id, { qty })}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogCell
                    key={`${o.id}:note`}
                    label="Nota del retazo"
                    className="w-80"
                    value={o.note ?? ''}
                    parse={parseOffcutNote}
                    onSave={(note) => update(o.id, { note })}
                  />
                </td>
                <td className="px-2 py-2">
                  <CatalogDeleteButton
                    name="retazo"
                    confirmText={offcutDeleteText(o)}
                    onDelete={() => remove(o.id)}
                    // Un retazo nunca está «en uso».
                    onConflict={() => undefined}
                  />
                </td>
              </tr>
            ))}
            {draft ? (
              <tr className="align-top" {...row.rowProps}>
                <td className="px-2 py-1">
                  <div className="flex items-start gap-1">
                    <CatalogDraftField
                      label="Largo"
                      className="w-20"
                      autoFocus
                      value={draft.lengthMm}
                      error={errors.lengthMm}
                      onChange={(v) => row.set('lengthMm', v)}
                    />
                    <span className="pt-1 text-ink-muted">×</span>
                    <CatalogDraftField
                      label="Ancho"
                      className="w-20"
                      value={draft.widthMm}
                      error={errors.widthMm}
                      onChange={(v) => row.set('widthMm', v)}
                    />
                  </div>
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Cantidad"
                    className="w-20"
                    value={draft.qty}
                    error={errors.qty}
                    onChange={(v) => row.set('qty', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Nota"
                    className="w-80"
                    value={draft.note}
                    error={errors.note}
                    onChange={(v) => row.set('note', v)}
                  />
                </td>
                <td className="px-2 py-2">
                  <button
                    type="button"
                    className="text-sm text-ink-muted hover:underline"
                    // Sin quitar el foco: salir de la fila la crearía antes de cancelar.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={row.close}
                  >
                    Cancelar
                  </button>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      ) : null}
      {row.failure ? (
        <p className="text-sm text-red-600" role="alert">
          {row.failure}
        </p>
      ) : null}
      <Button variant="ghost" disabled={draft !== null} onClick={row.open}>
        Nuevo retazo
      </Button>
    </div>
  );
}
