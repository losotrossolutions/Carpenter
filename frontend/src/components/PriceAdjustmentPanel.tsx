import { useState, type FormEvent } from 'react';
import { CATALOG_LIMITS } from '@core/catalogLimits';
import { Button } from '@/components/Button';
import { CatalogDraftField } from '@/components/CatalogDraftField';
import { parsePercent } from '@/lib/catalogEditor';
import { errMessage } from '@/lib/errMessage';
import { formatArs } from '@/lib/formatMoney';
import { previewPriceAdjustment, type PriceAdjustmentRequest } from '@/services/api';
import { ApiError } from '@/services/errors';
import type { CatalogEntity, CatalogTargets, PriceAdjustmentChange } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  /** Pestaña abierta, para el alcance «pestaña». */
  tab: CatalogEntity;
  /** Filas marcadas en las tres pestañas. */
  selected: Record<CatalogEntity, Set<string>>;
  onApplied: () => void;
};

type Scope = 'all' | 'tab' | 'selected';

const TARGET_KEYS: Record<CatalogEntity, keyof CatalogTargets> = {
  material: 'materials',
  edgeBanding: 'edgeBandings',
  hardware: 'hardware',
};

const ENTITY_LABELS: Record<CatalogEntity, string> = {
  material: 'Tablero',
  edgeBanding: 'Tapacanto',
  hardware: 'Herraje',
};

const TAB_LABELS: Record<CatalogEntity, string> = {
  material: 'Tableros',
  edgeBanding: 'Tapacantos',
  hardware: 'Herrajes',
};

const ROUND_OPTIONS = CATALOG_LIMITS.roundTo.map((step) => ({
  value: String(step),
  label: step.toLocaleString('es-AR'),
}));

const STALE_NOTICE = 'Los precios cambiaron desde la vista previa: volvé a ver los cambios.';

const changesKey = (changes: PriceAdjustmentChange[]) =>
  changes
    .map((c) => `${c.entity}:${c.entityId}:${c.oldPrice}:${c.newPrice}`)
    .sort()
    .join('|');

function formatDifference(change: PriceAdjustmentChange): string {
  const diff = Number(change.newPrice) - Number(change.oldPrice);
  return `${diff > 0 ? '+' : ''}${formatArs(diff)}`;
}

/** Ajuste masivo de precios por porcentaje, con vista previa. */
export function PriceAdjustmentPanel({ tab, selected, onApplied }: Props) {
  const materials = useAppStore((s) => s.materials);
  const edgeBandings = useAppStore((s) => s.edgeBandings);
  const hardware = useAppStore((s) => s.hardware);
  const apply = useAppStore((s) => s.applyPriceAdjustment);
  const refreshCatalog = useAppStore((s) => s.refreshCatalog);
  const [percentText, setPercentText] = useState('');
  const [roundTo, setRoundTo] = useState('1');
  const [scope, setScope] = useState<Scope>('all');
  const [preview, setPreview] = useState<{
    key: string;
    changes: PriceAdjustmentChange[];
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Solo las marcadas que siguen existiendo: un id borrado haría fallar el ajuste.
  const picked: Record<CatalogEntity, string[]> = {
    material: materials.filter((m) => selected.material.has(m.id)).map((m) => m.id),
    edgeBanding: edgeBandings.filter((e) => selected.edgeBanding.has(e.id)).map((e) => e.id),
    hardware: hardware.filter((h) => selected.hardware.has(h.id)).map((h) => h.id),
  };
  const pickedCount = picked.material.length + picked.edgeBanding.length + picked.hardware.length;

  const targets = (): CatalogTargets | null => {
    if (scope === 'all') return { materials: 'all', edgeBandings: 'all', hardware: 'all' };
    if (scope === 'tab') return { [TARGET_KEYS[tab]]: 'all' };
    if (pickedCount === 0) return null;
    const result: CatalogTargets = {};
    for (const entity of Object.keys(TARGET_KEYS) as CatalogEntity[]) {
      if (picked[entity].length > 0) result[TARGET_KEYS[entity]] = picked[entity];
    }
    return result;
  };

  const percent = parsePercent(percentText);
  const currentTargets = targets();
  const request: PriceAdjustmentRequest | null =
    percent.ok && currentTargets
      ? { percent: percent.value, roundTo: Number(roundTo), targets: currentTargets }
      : null;
  const requestKey = request ? JSON.stringify(request) : '';
  // Una vista previa solo vale para los datos con los que se pidió.
  const shown = preview && preview.key === requestKey ? preview.changes : null;

  const showChanges = async (e: FormEvent) => {
    e.preventDefault();
    if (!request || busy) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const changes = await previewPriceAdjustment(request);
      setPreview({ key: requestKey, changes });
    } catch (err) {
      setPreview(null);
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const discardStale = async () => {
    setPreview(null);
    setNotice(STALE_NOTICE);
    await refreshCatalog();
  };

  const applyChanges = async () => {
    if (!request || !shown || busy) return;
    const count = shown.length === 1 ? '1 precio' : `${shown.length} precios`;
    if (!window.confirm(`¿Aplicar ${percentText.trim().replace('%', '')} % a ${count}?`)) return;
    setBusy(true);
    setError(null);
    try {
      // La API recalcula al aplicar: se compara antes para no guardar importes que no se vieron.
      const fresh = await previewPriceAdjustment(request);
      if (changesKey(fresh) !== changesKey(shown)) {
        await discardStale();
        return;
      }
      await apply(request);
      setPreview(null);
      onApplied();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) await discardStale();
      else setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 text-sm">
      <h2 className="font-semibold text-ink">Actualizar precios</h2>
      <form className="flex flex-wrap items-start gap-3" onSubmit={(e) => void showChanges(e)}>
        <label className="space-y-1 text-xs text-ink-muted">
          <span className="block">Porcentaje</span>
          <CatalogDraftField
            label="Porcentaje"
            className="w-28"
            autoFocus
            value={percentText}
            error={percentText.trim() !== '' && !percent.ok ? percent.error : undefined}
            onChange={setPercentText}
          />
        </label>
        <label className="space-y-1 text-xs text-ink-muted">
          <span className="block">Redondeo</span>
          <CatalogDraftField
            type="select"
            options={ROUND_OPTIONS}
            label="Redondeo"
            value={roundTo}
            onChange={setRoundTo}
          />
        </label>
        <label className="space-y-1 text-xs text-ink-muted">
          <span className="block">Alcance</span>
          <CatalogDraftField
            type="select"
            options={[
              { value: 'all', label: 'Todo el catálogo' },
              { value: 'tab', label: `Pestaña ${TAB_LABELS[tab]}` },
              { value: 'selected', label: `Filas seleccionadas (${pickedCount})` },
            ]}
            label="Alcance"
            value={scope}
            onChange={(v) => setScope(v as Scope)}
          />
        </label>
        <Button type="submit" className="self-end" disabled={busy || !request}>
          Ver cambios
        </Button>
      </form>

      {scope === 'selected' && pickedCount === 0 ? (
        <p className="text-ink-muted">Marcá filas en las tablas para ajustarlas.</p>
      ) : null}
      {notice ? (
        <p className="text-amber-700" role="alert">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      {shown && shown.length === 0 ? <p className="text-ink-muted">Ningún precio cambia.</p> : null}
      {shown && shown.length > 0 ? (
        <>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-surface-border text-xs uppercase text-ink-muted">
                  <th className="px-2 py-2 font-medium">Tipo</th>
                  <th className="px-2 py-2 font-medium">Nombre</th>
                  <th className="px-2 py-2 text-right font-medium">Anterior → nuevo</th>
                  <th className="px-2 py-2 text-right font-medium">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={`${c.entity}:${c.entityId}`} className="border-b border-surface-border">
                    <td className="px-2 py-1 text-ink-muted">{ENTITY_LABELS[c.entity]}</td>
                    <td className="px-2 py-1 text-ink">{c.name}</td>
                    <td className="px-2 py-1 text-right text-ink">
                      {formatArs(Number(c.oldPrice))} → {formatArs(Number(c.newPrice))}
                    </td>
                    <td className="px-2 py-1 text-right text-ink-muted">{formatDifference(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button disabled={busy} onClick={() => void applyChanges()}>
            Aplicar
          </Button>
        </>
      ) : null}
    </div>
  );
}
