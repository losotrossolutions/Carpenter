import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { InUseConflict } from '@/services/types';

type Props = {
  conflict: InUseConflict;
  /** Columnas de la tabla. */
  colSpan: number;
  onClose: () => void;
};

/**
 * Fila bajo un ítem que no se pudo borrar, con los muebles que lo usan. El aviso queda pegado al
 * borde izquierdo (`sticky`) para que se vea aunque la tabla esté desplazada en horizontal.
 */
export function CatalogConflictRow({ conflict, colSpan, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [conflict]);

  return (
    <tr className="border-b border-surface-border">
      <td colSpan={colSpan} className="px-2 py-2">
        <div
          ref={ref}
          className="sticky left-0 w-80 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800"
          role="alert"
        >
          <p className="font-medium">
            No se puede borrar:{' '}
            {conflict.total === 1 ? 'lo usa 1 mueble' : `lo usan ${conflict.total} muebles`}
          </p>
          <ul className="mt-1 space-y-0.5">
            {conflict.usedBy.map((u) => (
              <li key={u.furnitureId}>
                <Link to={`/project/${u.projectId}`} className="underline">
                  {u.projectName} · {u.furnitureName}
                </Link>
              </li>
            ))}
          </ul>
          {conflict.total > conflict.usedBy.length ? (
            <p className="mt-1">y {conflict.total - conflict.usedBy.length} más.</p>
          ) : null}
          <button type="button" className="mt-1 underline" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </td>
    </tr>
  );
}
