import { useEffect, useState } from 'react';
import { errMessage } from '@/lib/errMessage';
import { formatDate } from '@/lib/formatDate';
import { listPriceAdjustments } from '@/services/api';
import type { PriceAdjustmentSummary, UndoResult } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  /** Cambia cuando se aplica un ajuste, para releer la lista. */
  version: number;
};

const formatPercent = (percent: string) =>
  `${Number(percent) > 0 ? '+' : ''}${Number(percent).toLocaleString('es-AR', {
    maximumFractionDigits: 3,
  })} %`;

const SKIP_REASONS: Record<UndoResult['skipped'][number]['reason'], string> = {
  changed: 'el precio cambió después del ajuste',
  deleted: 'ya no existe',
};

/** Últimos ajustes masivos, con la opción de deshacerlos. */
export function PriceAdjustmentList({ version }: Props) {
  const undo = useAppStore((s) => s.undoPriceAdjustment);
  const [adjustments, setAdjustments] = useState<PriceAdjustmentSummary[] | null>(null);
  const [result, setResult] = useState<UndoResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listPriceAdjustments().then(
      (data) => {
        if (cancelled) return;
        setAdjustments(data);
        setLoadError(null);
      },
      (e) => {
        if (!cancelled) setLoadError(errMessage(e));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [version, reloads]);

  const undoAdjustment = async (adjustment: PriceAdjustmentSummary) => {
    const label = `${formatPercent(adjustment.percent)} del ${formatDate(adjustment.createdAt)}`;
    if (!window.confirm(`¿Deshacer el ajuste ${label}?`)) return;
    setBusy(true);
    setResult(null);
    setUndoError(null);
    try {
      setResult(await undo(adjustment.id));
    } catch (e) {
      setUndoError(errMessage(e));
    } finally {
      // Se relee también ante un error: otra pestaña pudo haberlo deshecho.
      setReloads((n) => n + 1);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 text-sm">
      <h3 className="font-medium text-ink">Últimos ajustes</h3>
      {loadError ? (
        <p className="text-red-600" role="alert">
          {loadError}
        </p>
      ) : null}
      {undoError ? (
        <p className="text-red-600" role="alert">
          No se pudo deshacer: {undoError}
        </p>
      ) : null}

      {result ? (
        <div role="status" className="space-y-1 text-ink">
          <p>Precios restaurados: {result.restored.length}.</p>
          {result.skipped.length > 0 ? (
            <>
              <p className="text-amber-700">Saltados ({result.skipped.length}):</p>
              <ul className="text-amber-700">
                {result.skipped.map((s) => (
                  <li key={`${s.entity}:${s.entityId}`}>
                    {s.name ?? '(borrado)'}: {SKIP_REASONS[s.reason]}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}

      {!adjustments ? (
        loadError ? null : (
          <p className="text-ink-muted">Cargando…</p>
        )
      ) : adjustments.length === 0 ? (
        <p className="text-ink-muted">Todavía no hay ajustes.</p>
      ) : (
        <ul className="max-h-60 divide-y divide-surface-border overflow-y-auto">
          {adjustments.map((a) => (
            <li key={a.id} className="flex items-center gap-4 py-1.5">
              <span className="text-ink-muted">{formatDate(a.createdAt)}</span>
              <span className="w-20 text-right text-ink">{formatPercent(a.percent)}</span>
              <span className="text-ink-muted">
                {a.changeCount === 1 ? '1 cambio' : `${a.changeCount} cambios`}
              </span>
              <button
                type="button"
                className="ml-auto text-accent hover:text-accent-hover disabled:text-ink-muted disabled:opacity-60"
                disabled={busy || a.undoneAt !== null}
                onClick={() => void undoAdjustment(a)}
              >
                {a.undoneAt ? 'Deshecho' : 'Deshacer'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
