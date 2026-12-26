import { Fragment, useState } from 'react';
import { boardPriceFromM2, CATALOG_LIMITS, pricePerM2FromBoard } from '@core/catalogLimits';
import { Button } from '@/components/Button';
import { CatalogCell } from '@/components/CatalogCell';
import { CatalogConflictRow } from '@/components/CatalogConflictRow';
import { CatalogDeleteButton } from '@/components/CatalogDeleteButton';
import { CatalogDraftField } from '@/components/CatalogDraftField';
import { CatalogLastChange } from '@/components/CatalogLastChange';
import { useDraftRow } from '@/hooks/useDraftRow';
import {
  formatPriceText,
  materialPayload,
  parseCode,
  parseMm,
  parseName,
  parsePrice,
  parseSupplierCode,
  parseSupplierId,
  priceChangeKey,
  supplierOptions,
  type MaterialDraft,
} from '@/lib/catalogEditor';
import { formatSettingMm } from '@/lib/cutLayoutSettings';
import { boardDeleteText } from '@/lib/stockEditor';
import type { InUseConflict, PriceChange } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  latest: Map<string, PriceChange>;
  selected: Set<string>;
  onToggle: (id: string) => void;
  onHistory: (id: string, name: string) => void;
};

const EMPTY: MaterialDraft = {
  name: '',
  code: '',
  color: '',
  thicknessMm: '',
  boardLengthMm: '',
  boardWidthMm: '',
  hasGrain: false,
  price: '',
  supplierId: '',
  supplierCode: '',
};

const HEADERS = [
  '',
  'Color',
  'Nombre',
  'Código',
  'Espesor (mm)',
  'Placa largo × ancho (mm)',
  'Veta',
  'Precio m²',
  'Precio placa',
  'Proveedor',
  'Cód. proveedor',
  'Último cambio',
  '',
];

const parseFlag = (text: string) => ({ ok: true as const, value: text === 'true' });
const parseColor = (text: string) => ({ ok: true as const, value: text });

/** Tableros del catálogo, en el orden de la API. */
export function CatalogBoardsTable({ latest, selected, onToggle, onHistory }: Props) {
  const materials = useAppStore((s) => s.materials);
  const offcuts = useAppStore((s) => s.offcuts);
  const suppliers = supplierOptions(useAppStore((s) => s.suppliers));
  const create = useAppStore((s) => s.createMaterial);
  const update = useAppStore((s) => s.updateMaterial);
  const remove = useAppStore((s) => s.deleteMaterial);
  const row = useDraftRow(EMPTY, materialPayload, create);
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
            {materials.map((m) => {
              const price = Number(m.price);
              const sheetPrice = boardPriceFromM2(price, m.boardWidth, m.boardHeight);
              const thickness = formatSettingMm(m.thickness);
              const length = formatSettingMm(m.boardWidth);
              const width = formatSettingMm(m.boardHeight);
              return (
                <Fragment key={m.id}>
                  <tr className="border-b border-surface-border align-top">
                    <td className="px-2 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${m.name}`}
                        checked={selected.has(m.id)}
                        onChange={() => onToggle(m.id)}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${m.id}:color`}
                        type="color"
                        label="Color"
                        value={m.color}
                        parse={parseColor}
                        onSave={(color) => update(m.id, { color })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${m.id}:name`}
                        label="Nombre"
                        className="w-56"
                        value={m.name}
                        parse={parseName}
                        onSave={(name) => update(m.id, { name })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${m.id}:code`}
                        label="Código"
                        className="w-32"
                        value={m.code ?? ''}
                        parse={parseCode}
                        onSave={(code) => update(m.id, { code })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${m.id}:thickness`}
                        label="Espesor (mm)"
                        className="w-20"
                        value={thickness}
                        parse={(t) => parseMm(t, CATALOG_LIMITS.boardThicknessM)}
                        onSave={(v) => update(m.id, { thickness: v })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <div className="flex items-start gap-1">
                        <CatalogCell
                          key={`${m.id}:length`}
                          label="Largo de placa (mm)"
                          className="w-20"
                          value={length}
                          parse={(t) => parseMm(t, CATALOG_LIMITS.boardSideM)}
                          onSave={(boardWidth) => update(m.id, { boardWidth })}
                        />
                        <span className="pt-1 text-ink-muted">×</span>
                        <CatalogCell
                          key={`${m.id}:width`}
                          label="Ancho de placa (mm)"
                          className="w-20"
                          value={width}
                          parse={(t) => parseMm(t, CATALOG_LIMITS.boardSideM)}
                          onSave={(boardHeight) => update(m.id, { boardHeight })}
                        />
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      <CatalogCell
                        key={`${m.id}:hasGrain`}
                        type="checkbox"
                        label="Veta"
                        value={String(Boolean(m.hasGrain))}
                        parse={parseFlag}
                        onSave={(hasGrain) => update(m.id, { hasGrain })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${m.id}:price`}
                        label="Precio por m²"
                        className="w-32 text-right"
                        value={formatPriceText(price)}
                        parse={(t) => parsePrice(t, { positive: true })}
                        onSave={(v) => update(m.id, { price: v })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${m.id}:sheetPrice`}
                        label="Precio por placa"
                        className="w-32 text-right"
                        value={formatPriceText(sheetPrice)}
                        parse={(t) => parsePrice(t, { positive: true })}
                        onSave={(v) =>
                          update(m.id, {
                            price: pricePerM2FromBoard(v, m.boardWidth, m.boardHeight),
                          })
                        }
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${m.id}:supplier`}
                        type="select"
                        options={suppliers}
                        label="Proveedor"
                        className="w-40"
                        value={m.supplierId ?? ''}
                        parse={parseSupplierId}
                        onSave={(supplierId) => update(m.id, { supplierId })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogCell
                        key={`${m.id}:supplierCode`}
                        label="Cód. proveedor"
                        className="w-32"
                        value={m.supplierCode ?? ''}
                        parse={parseSupplierCode}
                        onSave={(supplierCode) => update(m.id, { supplierCode })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <CatalogLastChange
                        change={latest.get(priceChangeKey('material', m.id))}
                        onOpen={() => onHistory(m.id, m.name)}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <CatalogDeleteButton
                        name={m.name}
                        confirmText={boardDeleteText(m.name, m.id, offcuts)}
                        onDelete={() => remove(m.id)}
                        onConflict={(detail) => setConflict(detail && { id: m.id, detail })}
                      />
                    </td>
                  </tr>
                  {conflict?.id === m.id ? (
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
                  <div className="flex items-start gap-1">
                    <CatalogDraftField
                      label="Largo"
                      className="w-20"
                      value={draft.boardLengthMm}
                      error={errors.boardLengthMm}
                      onChange={(v) => row.set('boardLengthMm', v)}
                    />
                    <span className="pt-1 text-ink-muted">×</span>
                    <CatalogDraftField
                      label="Ancho"
                      className="w-20"
                      value={draft.boardWidthMm}
                      error={errors.boardWidthMm}
                      onChange={(v) => row.set('boardWidthMm', v)}
                    />
                  </div>
                </td>
                <td className="px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label="Veta"
                    checked={draft.hasGrain}
                    onChange={(e) => row.set('hasGrain', e.target.checked)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Precio m²"
                    className="w-32 text-right"
                    value={draft.price}
                    error={errors.price}
                    onChange={(v) => row.set('price', v)}
                  />
                </td>
                <td />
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
