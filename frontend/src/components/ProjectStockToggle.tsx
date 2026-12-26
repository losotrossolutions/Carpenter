import { useState } from 'react';
import { ApiError } from '@/services/errors';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  projectId: string;
  useStock: boolean;
  /** Con el stock ya descontado no se puede cambiar. */
  consumed: boolean;
  disabled?: boolean;
  /** Vuelve a pedir lo que la página muestra, ya con el ajuste guardado. */
  onSaved: () => Promise<void>;
};

function saveErrorText(e: unknown): string {
  if (e instanceof ApiError && e.status === 409) {
    return 'El stock ya está descontado: deshacé el descuento antes de cambiar este ajuste.';
  }
  return e instanceof Error ? e.message : 'No se pudo guardar el ajuste.';
}

/** Interruptor «Usar stock del taller» del proyecto. */
export function ProjectStockToggle({ projectId, useStock, consumed, disabled, onSaved }: Props) {
  const saveProjectUseStock = useAppStore((s) => s.saveProjectUseStock);
  /** Valor que se está guardando; null = sin guardado en curso. */
  const [pending, setPending] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Valor ya guardado que la página no llegó a volver a pedir; null = al día. */
  const [unreloaded, setUnreloaded] = useState<boolean | null>(null);

  const change = async (next: boolean) => {
    setError(null);
    setPending(next);
    try {
      try {
        await saveProjectUseStock(projectId, next);
      } catch (e) {
        setError(saveErrorText(e));
        return;
      }
      try {
        await onSaved();
        setUnreloaded(null);
      } catch {
        setUnreloaded(next);
      }
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="print:hidden" data-stock-toggle>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={pending ?? unreloaded ?? useStock}
          disabled={disabled || consumed || pending !== null}
          onChange={(e) => void change(e.target.checked)}
        />
        Usar stock del taller
        <span className="text-ink-muted" role="status" aria-live="polite">
          {pending !== null ? 'Guardando…' : ''}
        </span>
      </label>
      {error ? (
        <p role="alert" className="mt-1 text-sm text-red-600" data-stock-toggle-error>
          {error}
        </p>
      ) : null}
      {unreloaded !== null && unreloaded !== useStock ? (
        <p role="alert" className="mt-1 text-sm text-red-600" data-stock-toggle-stale>
          El ajuste se guardó, pero no se pudo volver a cargar: recargá la página antes de usar lo
          que se ve.
        </p>
      ) : null}
    </div>
  );
}
