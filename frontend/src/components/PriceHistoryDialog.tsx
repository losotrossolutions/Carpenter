import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { errMessage } from '@/lib/errMessage';
import { formatDate } from '@/lib/formatDate';
import { formatArs } from '@/lib/formatMoney';
import { listPriceChanges } from '@/services/api';
import type { CatalogEntity, PriceChange } from '@/services/types';

type Props = {
  entity: CatalogEntity;
  entityId: string;
  name: string;
  onClose: () => void;
};

/** Historial de precios de un ítem, del más nuevo al más viejo. */
export function PriceHistoryDialog({ entity, entityId, name, onClose }: Props) {
  const [changes, setChanges] = useState<PriceChange[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const actions = useRef<HTMLDivElement>(null);
  /** El botón que abrió el diálogo, para devolverle el foco al cerrar. */
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    actions.current?.querySelector('button')?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [opener]);

  useEffect(() => {
    let cancelled = false;
    setChanges(null);
    setError(null);
    listPriceChanges(entity, entityId).then(
      (data) => {
        if (!cancelled) setChanges(data);
      },
      (e) => {
        if (!cancelled) setError(errMessage(e));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [entity, entityId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <Card
        role="dialog"
        aria-modal="true"
        aria-label={`Historial de ${name}`}
        className="max-h-[80vh] w-full max-w-md overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-sm font-semibold text-ink">Historial de precios · {name}</h2>
        {error ? (
          <p className="mt-3 text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : !changes ? (
          <p className="mt-3 text-sm text-ink-muted">Cargando…</p>
        ) : changes.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">Sin cambios de precio.</p>
        ) : (
          <ul className="mt-3 divide-y divide-surface-border text-sm">
            {changes.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <span className="text-ink-muted">{formatDate(c.createdAt)}</span>
                <span className="text-ink">
                  de {formatArs(Number(c.oldPrice))} a {formatArs(Number(c.newPrice))}
                </span>
                <span className="w-16 text-right text-xs text-ink-muted">
                  {c.isUndo ? 'Deshacer' : c.adjustmentId ? 'Ajuste' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div ref={actions} className="mt-4 text-right">
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </Card>
    </div>
  );
}
