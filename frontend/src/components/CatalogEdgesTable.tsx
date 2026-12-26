import { Fragment, useState } from 'react';
import { CATALOG_LIMITS } from '@core/catalogLimits';
import { Button } from '@/components/Button';
import { CatalogCell } from '@/components/CatalogCell';
import { CatalogConflictRow } from '@/components/CatalogConflictRow';
import { CatalogDeleteButton } from '@/components/CatalogDeleteButton';
import { CatalogDraftField } from '@/components/CatalogDraftField';
import { CatalogLastChange } from '@/components/CatalogLastChange';
import { useDraftRow } from '@/hooks/useDraftRow';
import {
  edgeBandingPayload,
  formatPriceText,
  formatQtyText,
  parseCode,
  parseMm,
  parseName,
  parsePrice,
  parseRollLength,
  parseSupplierCode,
  parseSupplierId,
  priceChangeKey,
  supplierOptions,
  type EdgeBandingDraft,
} from '@/lib/catalogEditor';
import { formatSettingMm } from '@/lib/cutLayoutSettings';
import type { InUseConflict, PriceChange } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  latest: Map<string, PriceChange>;
  selected: Set<string>;
  onToggle: (id: string) => void;
  onHistory: (id: string, name: string) => void;
};

const EMPTY: EdgeBandingDraft = {
  name: '',
  code: '',
  color: '',
  thicknessMm: '',
  heightMm: '',
  discount: false,
  pricePerMeter: '',
  rollLengthM: '',
  supplierId: '',
  supplierCode: '',
};

const HEADERS = [
  '',
  'Color',
  'Nombre',
  'Código',
  'Espesor (mm)',
  'Alto (mm)',
  'Descuenta',
  'Precio por metro',
  'Proveedor',
  'Cód. proveedor',
  'Rollo (m)',
  'Último cambio',
  '',
];

const parseFlag = (text: string) => ({ ok: true as const, value: text === 'true' });
const parseColor = (text: string) => ({ ok: true as const, value: text });

/** Tapacantos del catálogo, en el orden de la API. */
export function CatalogEdgesTable({ latest, selected, onToggle, onHistory }: Props) {
  const edgeBandings = useAppStore((s) => s.edgeBandings);
  const suppliers = supplierOptions(useAppStore((s) => s.suppliers));
  const create = useAppStore((s) => s.createEdgeBanding);
  const update = useAppStore((s) => s.updateEdgeBanding);
  const remove = useAppStore((s) => s.deleteEdgeBanding);
  const row = useDraftRow(EMPTY, edgeBandingPayload, create);
  const { draft, errors } = row;
  const [conflict, setConflict] = useState<{ id: string; detail: InUseConflict } | null>(null);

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
            {edgeBandings.map((b) => {
              const price = Number(b.pricePerMeter);
              const thickness = formatSettingMm(b.thickness);
              const height = formatSettingMm(b.height);
              return (
                <Fragment key={b.id}>
                  <tr className="border-b border-surface-border align-top">
                    <td className="px-2 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${b.name}`}
                        checked={selected.has(b.id)}
                        onChange={() => onToggle(b.id)}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${b.id}:color`}
                        type="color"
                        label="Color"
                        value={b.color}
                        parse={parseColor}
                        onSave={(color) => update(b.id, { color })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${b.id}:name`}
                        label="Nombre"
                        className="w-56"
                        value={b.name}
                        parse={parseName}
                        onSave={(name) => update(b.id, { name })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${b.id}:code`}
                        label="Código"
                        className="w-32"
                        value={b.code ?? ''}
                        parse={parseCode}
                        onSave={(code) => update(b.id, { code })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${b.id}:thickness`}
                        label="Espesor (mm)"
                        className="w-20"
                        value={thickness}
                        parse={(t) => parseMm(t, CATALOG_LIMITS.edgeThicknessM)}
                        onSave={(v) => update(b.id, { thickness: v })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${b.id}:height`}
                        label="Alto (mm)"
                        className="w-20"
                        value={height}
                        parse={(t) => parseMm(t, CATALOG_LIMITS.edgeHeightM)}
                        onSave={(v) => update(b.id, { height: v })}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <CatalogCell
                        key={`${b.id}:discount`}
                        type="checkbox"
                        label="Descuenta"
                        value={String(b.discount)}
                        parse={parseFlag}
                        onSave={(discount) => update(b.id, { discount })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${b.id}:price`}
                        label="Precio por metro"
                        className="w-32 text-right"
                        value={formatPriceText(price)}
                        parse={parsePrice}
                        onSave={(pricePerMeter) => update(b.id, { pricePerMeter })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${b.id}:supplier`}
                        type="select"
                        options={suppliers}
                        label="Proveedor"
                        className="w-40"
                        value={b.supplierId ?? ''}
                        parse={parseSupplierId}
                        onSave={(supplierId) => update(b.id, { supplierId })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${b.id}:supplierCode`}
                        label="Cód. proveedor"
                        className="w-32"
                        value={b.supplierCode ?? ''}
                        parse={parseSupplierCode}
                        onSave={(supplierCode) => update(b.id, { supplierCode })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${b.id}:rollLength`}
                        label="Rollo (m)"
                        className="w-20"
                        value={formatQtyText(b.rollLengthM)}
                        parse={parseRollLength}
                        onSave={(rollLengthM) => update(b.id, { rollLengthM })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogLastChange
                        change={latest.get(priceChangeKey('edgeBanding', b.id))}
                        onOpen={() => onHistory(b.id, b.name)}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <CatalogDeleteButton
                        name={b.name}
                        onDelete={() => remove(b.id)}
                        onConflict={(detail) => setConflict(detail && { id: b.id, detail })}
                      />
                    </td>
                  </tr>
                  {conflict?.id === b.id ? (
                    <CatalogConflictRow
                      conflict={conflict.detail}
                      colSpan={HEADERS.length}
                      onClose={() => setConflict(null)}
                    />
                  ) : null}
                </Fragment>
              );
            })}
            {draft ? (
              <tr className="align-top" {...row.rowProps}>
                <td />
                <td className="px-2 py-1">
                  <CatalogDraftField
                    type="color"
                    label="Color"
                    value={draft.color || '#d6d3d1'}
                    onChange={(v) => row.set('color', v)}
                  />
                </td>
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
                    label="Código"
                    className="w-32"
                    value={draft.code}
                    error={errors.code}
                    onChange={(v) => row.set('code', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Espesor"
                    className="w-20"
                    value={draft.thicknessMm}
                    error={errors.thicknessMm}
                    onChange={(v) => row.set('thicknessMm', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Alto"
                    className="w-20"
                    value={draft.heightMm}
                    error={errors.heightMm}
                    onChange={(v) => row.set('heightMm', v)}
                  />
                </td>
                <td className="px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label="Descuenta"
                    checked={draft.discount}
                    onChange={(e) => row.set('discount', e.target.checked)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Precio"
                    className="w-32 text-right"
                    value={draft.pricePerMeter}
                    error={errors.pricePerMeter}
                    onChange={(v) => row.set('pricePerMeter', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    type="select"
                    options={suppliers}
                    label="Proveedor"
                    className="w-40"
                    value={draft.supplierId}
                    onChange={(v) => row.set('supplierId', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Cód. proveedor"
                    className="w-32"
                    value={draft.supplierCode}
                    error={errors.supplierCode}
                    onChange={(v) => row.set('supplierCode', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Rollo (m)"
                    className="w-20"
                    value={draft.rollLengthM}
                    error={errors.rollLengthM}
                    onChange={(v) => row.set('rollLengthM', v)}
                  />
                </td>
                <td />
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
