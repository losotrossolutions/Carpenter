import { useState } from 'react';
import { inUseConflictOf } from '@/lib/catalogEditor';
import { errMessage } from '@/lib/errMessage';
import type { InUseConflict } from '@/services/types';

type Props = {
  /** Nombre del ítem, para la confirmación. */
  name: string;
  /** Mensaje de confirmación; por defecto, «¿Borrar «nombre»?». */
  confirmText?: string;
  onDelete: () => Promise<void>;
  /** El 409 «en uso» (null al reintentar); lo pinta la tabla en una fila aparte. */
  onConflict: (conflict: InUseConflict | null) => void;
};

/** Borra con confirmación; si el ítem está en uso, lo informa con `onConflict`. */
export function CatalogDeleteButton({ name, confirmText, onDelete, onConflict }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!window.confirm(confirmText ?? `¿Borrar «${name}»?`)) return;
    onConflict(null);
    setError(null);
    setBusy(true);
    try {
      await onDelete();
    } catch (e) {
      const inUse = inUseConflictOf(e);
      if (inUse) onConflict(inUse);
      else setError(errMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        className="text-sm text-red-700 hover:underline disabled:opacity-50"
        disabled={busy}
        onClick={() => void remove()}
      >
        Borrar
      </button>
      {error ? (
        <p className="mt-1 max-w-[16rem] text-xs text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
