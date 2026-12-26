import { CatalogCell } from '@/components/CatalogCell';
import { CatalogDeleteButton } from '@/components/CatalogDeleteButton';
import { CatalogDraftField } from '@/components/CatalogDraftField';
import { Button } from '@/components/Button';
import { useDraftRow } from '@/hooks/useDraftRow';
import {
  parseEmail,
  parseNotes,
  parsePhone,
  parseSupplierName,
  supplierDeleteText,
  supplierItemCount,
  supplierPayload,
  type SupplierDraft,
} from '@/lib/catalogEditor';
import { useAppStore } from '@/store/useAppStore';

const EMPTY: SupplierDraft = { name: '', phone: '', email: '', notes: '' };

const HEADERS = ['Nombre', 'Teléfono', 'Mail', 'Notas', ''];

/** Proveedores del catálogo, en el orden de la API. */
export function CatalogSuppliersTable() {
  const suppliers = useAppStore((s) => s.suppliers);
  const materials = useAppStore((s) => s.materials);
  const edgeBandings = useAppStore((s) => s.edgeBandings);
  const hardware = useAppStore((s) => s.hardware);
  const create = useAppStore((s) => s.createSupplier);
  const update = useAppStore((s) => s.updateSupplier);
  const remove = useAppStore((s) => s.deleteSupplier);
  const row = useDraftRow(EMPTY, supplierPayload, create);
  const { draft, errors } = row;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-surface-border text-xs uppercase text-ink-muted">
              {HEADERS.map((h, i) => (
                <th key={i} className="px-2 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id} className="border-b border-surface-border align-top">
                <td className="px-2 py-1">
                  <CatalogCell
                    key={`${s.id}:name`}
                    label="Nombre"
                    className="w-56"
                    value={s.name}
                    parse={parseSupplierName}
                    onSave={(name) => update(s.id, { name })}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogCell
                    key={`${s.id}:phone`}
                    label="Teléfono"
                    className="w-40"
                    value={s.phone ?? ''}
                    parse={parsePhone}
                    onSave={(phone) => update(s.id, { phone })}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogCell
                    key={`${s.id}:email`}
                    label="Mail"
                    className="w-56"
                    value={s.email ?? ''}
                    parse={parseEmail}
                    onSave={(email) => update(s.id, { email })}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogCell
                    key={`${s.id}:notes`}
                    label="Notas"
                    className="w-80"
                    value={s.notes ?? ''}
                    parse={parseNotes}
                    onSave={(notes) => update(s.id, { notes })}
                  />
                </td>
                <td className="px-2 py-2">
                  <CatalogDeleteButton
                    name={s.name}
                    confirmText={supplierDeleteText(
                      s.name,
                      supplierItemCount(s.id, { materials, edgeBandings, hardware }),
                    )}
                    onDelete={() => remove(s.id)}
                    // Borrar un proveedor nunca da 409: sus ítems quedan sin proveedor.
                    onConflict={() => undefined}
                  />
                </td>
              </tr>
            ))}
            {draft ? (
              <tr className="align-top" {...row.rowProps}>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Nombre"
                    className="w-56"
                    autoFocus
                    value={draft.name}
                    error={errors.name}
                    onChange={(v) => row.set('name', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Teléfono"
                    className="w-40"
                    value={draft.phone}
                    error={errors.phone}
                    onChange={(v) => row.set('phone', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Mail"
                    className="w-56"
                    value={draft.email}
                    error={errors.email}
                    onChange={(v) => row.set('email', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Notas"
                    className="w-80"
                    value={draft.notes}
                    error={errors.notes}
                    onChange={(v) => row.set('notes', v)}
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
      </div>
      {row.failure ? (
        <p className="text-sm text-red-600" role="alert">
          {row.failure}
        </p>
      ) : null}
      <Button variant="ghost" disabled={draft !== null} onClick={row.open}>
        Nuevo
      </Button>
    </div>
  );
}
