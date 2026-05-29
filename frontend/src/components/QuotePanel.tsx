import { useEffect, useState } from 'react';
import * as api from '@/services/api';
import type { Material, ModuleItem } from '@/services/types';
import { Button } from './Button';
import { Card } from './Card';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  /** Proyecto actual (misma fuente que el workspace). */
  projectId: string;
};

function formatMoney(n: number): string {
  return n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Misma regla que el backend: volumen × precio unitario del material. */
function lineTotal(m: ModuleItem, materials: Material[]): number | null {
  const mat = materials.find((x) => x.id === m.materialId);
  if (!mat) return null;
  const vol = m.width * m.height * m.depth;
  const unit = Number(mat.price);
  if (!Number.isFinite(unit)) return null;
  return vol * unit;
}

export function QuotePanel({ projectId }: Props) {
  const rooms = useAppStore((s) => s.rooms);
  const materials = useAppStore((s) => s.materials);
  const modulesSignal = useAppStore((s) => s.modules);
  const quote = useAppStore((s) => s.quote);
  const refreshQuote = useAppStore((s) => s.refreshQuote);
  const quoteLoading = useAppStore((s) => s.loading.quote);

  const [projectModules, setProjectModules] = useState<ModuleItem[]>([]);
  const [listLoading, setListLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setListLoading(true);
    async function load() {
      try {
        const all = await api.listModules();
        if (cancelled) return;
        const roomIds = new Set(rooms.map((r) => r.id));
        setProjectModules(all.filter((m) => roomIds.has(m.roomId)));
      } catch {
        if (!cancelled) setProjectModules([]);
      } finally {
        if (!cancelled) setListLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [rooms, modulesSignal]);

  return (
    <Card>
      <div className="mb-4 flex flex-col gap-3 border-b border-surface-border pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">Presupuesto</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Desglose por módulo (importe estimado con precios de material). El total se obtiene del
            servidor.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          className="shrink-0"
          disabled={quoteLoading || !projectId}
          onClick={() => void refreshQuote()}
        >
          {quoteLoading ? 'Recalculando…' : 'Recalcular'}
        </Button>
      </div>

      {listLoading ? (
        <p className="py-6 text-center text-sm text-ink-muted">Cargando módulos…</p>
      ) : projectModules.length === 0 ? (
        <p className="rounded-lg border border-dashed border-surface-border bg-surface px-4 py-8 text-center text-sm text-ink-muted">
          No hay módulos en este proyecto. Añade módulos en una habitación para ver el desglose.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-surface-border">
          <table className="w-full min-w-[320px] text-left text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-3 py-2 font-medium">Módulo</th>
                <th className="px-3 py-2 font-medium">Medidas (m)</th>
                <th className="px-3 py-2 font-medium">Material</th>
                <th className="px-3 py-2 text-right font-medium">Importe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border bg-white">
              {projectModules.map((m) => {
                const lt = lineTotal(m, materials);
                const matName = materials.find((x) => x.id === m.materialId)?.name ?? '—';
                return (
                  <tr key={m.id}>
                    <td className="px-3 py-2.5 font-medium text-ink">{m.type}</td>
                    <td className="px-3 py-2.5 tabular-nums text-ink-muted">
                      {m.width} × {m.height} × {m.depth}
                    </td>
                    <td className="max-w-[140px] truncate px-3 py-2.5 text-ink-muted" title={matName}>
                      {matName}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                      {lt != null ? `${formatMoney(lt)} €` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-1 border-t border-surface-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Total (servidor)
        </span>
        <span className="text-xl font-semibold tabular-nums text-ink">
          {quoteLoading ? '…' : quote ? `${quote.totalPrice} €` : '—'}
        </span>
      </div>
    </Card>
  );
}
