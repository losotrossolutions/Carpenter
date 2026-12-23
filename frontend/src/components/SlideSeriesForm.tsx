import { useState, type FormEvent } from 'react';
import { buildSlideSeries, type SlideSeriesResult } from '@core/catalogSeries';
import { CATALOG_LIMITS } from '@core/catalogLimits';
import type { HardwareUnit } from '@core/types';
import { Button } from '@/components/Button';
import { CatalogDraftField } from '@/components/CatalogDraftField';
import {
  catalogErrorText,
  formatPriceText,
  parseFamily,
  parseMm,
  parsePrice,
} from '@/lib/catalogEditor';
import { mToMm } from '@/lib/cutLayoutSettings';
import { createHardware } from '@/services/api';
import { useAppStore } from '@/store/useAppStore';

type Props = { onClose: () => void };

type SeriesDraft = {
  family: string;
  fromMm: string;
  toMm: string;
  stepMm: string;
  firstPrice: string;
  stepPrice: string;
  unit: HardwareUnit;
  sideClearanceMm: string;
};

type Report = { created: string[]; failed: { code: string; reason: string }[] };

const EMPTY: SeriesDraft = {
  family: '',
  fromMm: '',
  toMm: '',
  stepMm: '',
  firstPrice: '',
  stepPrice: '',
  unit: 'pair',
  sideClearanceMm: '',
};

const FIELDS: { key: Exclude<keyof SeriesDraft, 'unit'>; label: string }[] = [
  { key: 'family', label: 'Familia' },
  { key: 'fromMm', label: 'Desde (mm)' },
  { key: 'toMm', label: 'Hasta (mm)' },
  { key: 'stepMm', label: 'Paso (mm)' },
  { key: 'firstPrice', label: 'Precio inicial' },
  { key: 'stepPrice', label: 'Aumento por paso' },
  { key: 'sideClearanceMm', label: 'Holgura (mm)' },
];

const UNIT_OPTIONS = [
  { value: 'pair', label: 'Par' },
  { value: 'unit', label: 'Unidad' },
];

const parseWholeMm = (text: string) =>
  /^\d+$/.test(text.trim())
    ? { ok: true as const, value: Number(text.trim()) }
    : { ok: false as const, error: 'Milímetros enteros.' };

/** Valida los campos y, si todos valen, arma la lista de correderas. */
function readSeries(draft: SeriesDraft): {
  errors: Partial<Record<keyof SeriesDraft, string>>;
  series: SlideSeriesResult | null;
} {
  const errors: Partial<Record<keyof SeriesDraft, string>> = {};
  const read = <T,>(
    key: keyof SeriesDraft,
    parsed: { ok: true; value: T } | { ok: false; error: string },
  ): T | undefined => {
    if (parsed.ok) return parsed.value;
    // Los campos todavía vacíos no muestran error.
    if (draft[key].trim() !== '') errors[key] = parsed.error;
    return undefined;
  };

  const family = read('family', parseFamily(draft.family));
  const fromMm = read('fromMm', parseWholeMm(draft.fromMm));
  const toMm = read('toMm', parseWholeMm(draft.toMm));
  const stepMm = read('stepMm', parseWholeMm(draft.stepMm));
  const firstPrice = read('firstPrice', parsePrice(draft.firstPrice));
  const stepPrice = read('stepPrice', parsePrice(draft.stepPrice));
  const clearanceM = read(
    'sideClearanceMm',
    parseMm(draft.sideClearanceMm, CATALOG_LIMITS.sideClearanceM),
  );

  if (
    family === undefined ||
    fromMm === undefined ||
    toMm === undefined ||
    stepMm === undefined ||
    firstPrice === undefined ||
    stepPrice === undefined ||
    clearanceM === undefined
  ) {
    return { errors, series: null };
  }
  const series = buildSlideSeries({
    family,
    fromMm,
    toMm,
    stepMm,
    firstPrice,
    stepPrice,
    unit: draft.unit,
    sideClearanceMm: mToMm(clearanceM),
  });
  return { errors, series };
}

/** Alta de los largos de una familia de correderas, de a una. */
export function SlideSeriesForm({ onClose }: Props) {
  const refreshCatalog = useAppStore((s) => s.refreshCatalog);
  const [draft, setDraft] = useState<SeriesDraft>(EMPTY);
  const [creating, setCreating] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const { errors, series } = readSeries(draft);
  const items = series && 'items' in series ? series.items : [];

  const set = <K extends keyof SeriesDraft>(key: K, value: SeriesDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setReport(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (creating || report || items.length === 0) return;
    setCreating(true);
    const result: Report = { created: [], failed: [] };
    for (const item of items) {
      try {
        await createHardware(item);
        result.created.push(item.code);
      } catch (err) {
        result.failed.push({ code: item.code, reason: catalogErrorText(err) });
      }
    }
    await refreshCatalog();
    setReport(result);
    setCreating(false);
  };

  return (
    <form
      className="space-y-3 rounded-lg border border-surface-border p-3 text-sm"
      onSubmit={(e) => void submit(e)}
    >
      <h3 className="font-medium text-ink">Serie de correderas</h3>
      <fieldset className="flex flex-wrap items-start gap-3" disabled={creating}>
        {FIELDS.map(({ key, label }) => (
          <label key={key} className="space-y-1 text-xs text-ink-muted">
            <span className="block">{label}</span>
            <CatalogDraftField
              label={label}
              className={key === 'family' ? 'w-48' : 'w-28'}
              autoFocus={key === 'family'}
              value={draft[key]}
              error={errors[key]}
              onChange={(v) => set(key, v)}
            />
          </label>
        ))}
        <label className="space-y-1 text-xs text-ink-muted">
          <span className="block">Unidad</span>
          <CatalogDraftField
            type="select"
            options={UNIT_OPTIONS}
            label="Unidad"
            value={draft.unit}
            onChange={(v) => set('unit', v as HardwareUnit)}
          />
        </label>
      </fieldset>

      {series && 'error' in series ? (
        <p className="text-red-600" role="alert">
          {series.error}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className="space-y-1 text-ink">
          {items.map((item) => (
            <li key={item.code}>
              {item.name} ({item.code}): $ {formatPriceText(item.price)}
            </li>
          ))}
        </ul>
      ) : null}

      {report ? (
        <div role="status" className="space-y-1">
          <p className="text-ink">
            Creadas ({report.created.length}): {report.created.join(', ') || 'ninguna'}
          </p>
          {report.failed.length > 0 ? (
            <>
              <p className="text-red-600">Fallidas ({report.failed.length}):</p>
              <ul className="text-red-600">
                {report.failed.map((f) => (
                  <li key={f.code}>
                    {f.code}: {f.reason}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={creating || report !== null || items.length === 0}>
          {creating ? 'Creando…' : `Crear ${items.length || ''}`.trim()}
        </Button>
        <Button variant="ghost" disabled={creating} onClick={onClose}>
          Cerrar
        </Button>
      </div>
    </form>
  );
}
