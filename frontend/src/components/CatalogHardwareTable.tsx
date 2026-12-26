import { Fragment, useState } from 'react';
import { CATALOG_LIMITS } from '@core/catalogLimits';
import type { HardwareKind, HardwareUnit } from '@core/types';
import { Button } from '@/components/Button';
import { CatalogCell } from '@/components/CatalogCell';
import { CatalogConflictRow } from '@/components/CatalogConflictRow';
import { CatalogDeleteButton } from '@/components/CatalogDeleteButton';
import { CatalogDraftField } from '@/components/CatalogDraftField';
import { CatalogLastChange } from '@/components/CatalogLastChange';
import { HardwareDrillingDialog } from '@/components/HardwareDrillingDialog';
import { SlideSeriesForm } from '@/components/SlideSeriesForm';
import { useDraftRow } from '@/hooks/useDraftRow';
import {
  formatPriceText,
  formatQtyText,
  groupHardware,
  hardwarePayload,
  parseCode,
  parseMm,
  parseName,
  parsePackQty,
  parsePrice,
  parseSupplierCode,
  parseSupplierId,
  priceChangeKey,
  supplierOptions,
  type HardwareDraft,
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

const EMPTY: HardwareDraft = {
  name: '',
  code: '',
  kind: 'hinge',
  unit: 'unit',
  price: '',
  family: '',
  lengthMm: '',
  sideClearanceMm: '',
  packQty: '',
  supplierId: '',
  supplierCode: '',
};

const KIND_OPTIONS = [
  { value: 'hinge', label: 'Bisagra' },
  { value: 'slide', label: 'Corredera' },
  { value: 'handle', label: 'Manija' },
];

const UNIT_OPTIONS = [
  { value: 'unit', label: 'Unidad' },
  { value: 'pair', label: 'Par' },
];

const HEADERS = [
  '',
  'Nombre',
  'Código',
  'Unidad',
  'Precio',
  'Largo (mm)',
  'Holgura (mm)',
  'Perforación',
  'Proveedor',
  'Cód. proveedor',
  'Caja',
  'Último cambio',
  '',
];

const parseUnit = (text: string) => ({ ok: true as const, value: text as HardwareUnit });

/** Herrajes agrupados por tipo; las correderas, por familia y largo. */
export function CatalogHardwareTable({ latest, selected, onToggle, onHistory }: Props) {
  const hardware = useAppStore((s) => s.hardware);
  const suppliers = supplierOptions(useAppStore((s) => s.suppliers));
  const create = useAppStore((s) => s.createHardware);
  const update = useAppStore((s) => s.updateHardware);
  const remove = useAppStore((s) => s.deleteHardware);
  const row = useDraftRow(EMPTY, hardwarePayload, create);
  const { draft, errors } = row;
  const [conflict, setConflict] = useState<{ id: string; detail: InUseConflict } | null>(null);
  const [seriesOpen, setSeriesOpen] = useState(false);
  const [drillingId, setDrillingId] = useState<string | null>(null);
  const drilled = hardware.find((h) => h.id === drillingId);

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
            {groupHardware(hardware).map((group) => (
              <Fragment key={group.key}>
                <tr>
                  <th colSpan={HEADERS.length} className="bg-surface px-2 py-1 text-ink">
                    {group.label}
                  </th>
                </tr>
                {group.items.map((h) => {
                  const price = Number(h.price);
                  const length = h.lengthM === null ? '' : formatSettingMm(h.lengthM);
                  const clearance =
                    h.sideClearanceM === null ? '' : formatSettingMm(h.sideClearanceM);
                  return (
                    <Fragment key={h.id}>
                      <tr className="border-b border-surface-border align-top">
                        <td className="px-2 py-2">
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar ${h.name}`}
                            checked={selected.has(h.id)}
                            onChange={() => onToggle(h.id)}
                          />
                        </td>
                        <td className="px-2 py-1">
                          <CatalogCell
                            key={`${h.id}:name`}
                            label="Nombre"
                            className="w-64"
                            value={h.name}
                            parse={parseName}
                            onSave={(name) => update(h.id, { name })}
                          />
                        </td>
                        <td className="px-2 py-1">
                          <CatalogCell
                            key={`${h.id}:code`}
                            label="Código"
                            className="w-40"
                            value={h.code ?? ''}
                            parse={parseCode}
                            onSave={(code) => update(h.id, { code })}
                          />
                        </td>
                        <td className="px-2 py-1">
                          <CatalogCell
                            key={`${h.id}:unit`}
                            type="select"
                            options={UNIT_OPTIONS}
                            label="Unidad"
                            value={h.unit}
                            parse={parseUnit}
                            onSave={(unit) => update(h.id, { unit })}
                          />
                        </td>
                        <td className="px-2 py-1">
                          <CatalogCell
                            key={`${h.id}:price`}
                            label="Precio"
                            className="w-32 text-right"
                            value={formatPriceText(price)}
                            parse={parsePrice}
                            onSave={(v) => update(h.id, { price: v })}
                          />
                        </td>
                        <td className="px-2 py-1">
                          {h.kind === 'slide' ? (
                            <CatalogCell
                              key={`${h.id}:length`}
                              label="Largo (mm)"
                              className="w-20"
                              value={length}
                              parse={(t) => parseMm(t, CATALOG_LIMITS.slideLengthM)}
                              onSave={(lengthM) => update(h.id, { lengthM })}
                            />
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                        <td className="px-2 py-1">
                          {h.kind === 'slide' ? (
                            <CatalogCell
                              key={`${h.id}:clearance`}
                              label="Holgura (mm)"
                              className="w-20"
                              value={clearance}
                              parse={(t) => parseMm(t, CATALOG_LIMITS.sideClearanceM)}
                              onSave={(sideClearanceM) => update(h.id, { sideClearanceM })}
                            />
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          {h.kind === 'hinge' || h.kind === 'slide' ? (
                            <button
                              type="button"
                              className="text-sm text-accent hover:underline"
                              aria-label={`Perforación de ${h.name}`}
                              onClick={() => setDrillingId(h.id)}
                            >
                              Perforación
                            </button>
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                        <td className="px-2 py-1">
                          <CatalogCell
                            key={`${h.id}:supplier`}
                            type="select"
                            options={suppliers}
                            label="Proveedor"
                            className="w-40"
                            value={h.supplierId ?? ''}
                            parse={parseSupplierId}
                            onSave={(supplierId) => update(h.id, { supplierId })}
                          />
                        </td>
                        <td className="px-2 py-1">
                          <CatalogCell
                            key={`${h.id}:supplierCode`}
                            label="Cód. proveedor"
                            className="w-32"
                            value={h.supplierCode ?? ''}
                            parse={parseSupplierCode}
                            onSave={(supplierCode) => update(h.id, { supplierCode })}
                          />
                        </td>
                        <td className="px-2 py-1">
                          <div className="flex items-start gap-1">
                            <CatalogCell
                              key={`${h.id}:packQty`}
                              label={h.unit === 'pair' ? 'Caja (pares)' : 'Caja (u.)'}
                              className="w-20"
                              value={formatQtyText(h.packQty)}
                              parse={parsePackQty}
                              onSave={(packQty) => update(h.id, { packQty })}
                            />
                            <span className="pt-1 text-ink-muted">
                              {h.unit === 'pair' ? 'pares' : 'u.'}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-1">
                          <CatalogLastChange
                            change={latest.get(priceChangeKey('hardware', h.id))}
                            onOpen={() => onHistory(h.id, h.name)}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <CatalogDeleteButton
                            name={h.name}
                            onDelete={() => remove(h.id)}
                            onConflict={(detail) => setConflict(detail && { id: h.id, detail })}
                          />
                        </td>
                      </tr>
                      {conflict?.id === h.id ? (
                        <CatalogConflictRow
                          conflict={conflict.detail}
                          colSpan={HEADERS.length}
                          onClose={() => setConflict(null)}
                        />
                      ) : null}
                    </Fragment>
                  );
                })}
              </Fragment>
            ))}
            {draft ? (
              <tr className="align-top" {...row.rowProps}>
                <td />
                <td className="space-y-1 px-2 py-1">
                  <CatalogDraftField
                    type="select"
                    options={KIND_OPTIONS}
                    label="Tipo"
                    value={draft.kind}
                    onChange={(v) => row.set('kind', v as HardwareKind)}
                  />
                  <CatalogDraftField
                    label="Nombre"
                    className="w-64"
                    autoFocus
                    value={draft.name}
                    error={errors.name}
                    onChange={(v) => row.set('name', v)}
                  />
                  {draft.kind === 'slide' ? (
                    <CatalogDraftField
                      label="Familia"
                      className="w-64"
                      value={draft.family}
                      error={errors.family}
                      onChange={(v) => row.set('family', v)}
                    />
                  ) : null}
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Código"
                    className="w-40"
                    value={draft.code}
                    error={errors.code}
                    onChange={(v) => row.set('code', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    type="select"
                    options={UNIT_OPTIONS}
                    label="Unidad"
                    value={draft.unit}
                    onChange={(v) => row.set('unit', v as HardwareUnit)}
                  />
                </td>
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label="Precio"
                    className="w-32 text-right"
                    value={draft.price}
                    error={errors.price}
                    onChange={(v) => row.set('price', v)}
                  />
                </td>
                <td className="px-2 py-1">
                  {draft.kind === 'slide' ? (
                    <CatalogDraftField
                      label="Largo"
                      className="w-20"
                      value={draft.lengthMm}
                      error={errors.lengthMm}
                      onChange={(v) => row.set('lengthMm', v)}
                    />
                  ) : null}
                </td>
                <td className="px-2 py-1">
                  {draft.kind === 'slide' ? (
                    <CatalogDraftField
                      label="Holgura"
                      className="w-20"
                      value={draft.sideClearanceMm}
                      error={errors.sideClearanceMm}
                      onChange={(v) => row.set('sideClearanceMm', v)}
                    />
                  ) : null}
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
                <td className="px-2 py-1">
                  <CatalogDraftField
                    label={draft.unit === 'pair' ? 'Caja (pares)' : 'Caja (u.)'}
                    className="w-20"
                    value={draft.packQty}
                    error={errors.packQty}
                    onChange={(v) => row.set('packQty', v)}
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
      <div className="flex gap-2">
        <Button variant="ghost" disabled={draft !== null} onClick={row.open}>
          Nuevo
        </Button>
        <Button variant="ghost" disabled={seriesOpen} onClick={() => setSeriesOpen(true)}>
          Serie de correderas
        </Button>
      </div>
      {seriesOpen ? <SlideSeriesForm onClose={() => setSeriesOpen(false)} /> : null}
      {drilled && (drilled.kind === 'hinge' || drilled.kind === 'slide') ? (
        <HardwareDrillingDialog
          key={drilled.id}
          hardware={drilled}
          kind={drilled.kind}
          onSave={(drilling) => update(drilled.id, { drilling })}
          onClose={() => setDrillingId(null)}
        />
      ) : null}
    </div>
  );
}
