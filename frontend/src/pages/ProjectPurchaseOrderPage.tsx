import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  purchaseOrderFileName,
  purchaseOrderToCsv,
  type PurchaseOrderDocument,
} from '@core/purchaseOrder';
import { Button } from '@/components/Button';
import { PurchaseOrderSupplierCard } from '@/components/PurchaseOrderSupplierCard';
import { downloadCsv } from '@/lib/cutListExport';
import { formatArs } from '@/lib/formatMoney';
import * as api from '@/services/api';
import { useAppStore } from '@/store/useAppStore';

/** Fecha local como dd/mm/aaaa. */
function formatDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

/** Pedido de materiales del proyecto: una tarjeta por proveedor y una hoja A4 cada una. */
export function ProjectPurchaseOrderPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const flushFurnitureSaves = useAppStore((s) => s.flushFurnitureSaves);
  const flushCutSettingsSave = useAppStore((s) => s.flushCutSettingsSave);
  const [doc, setDoc] = useState<PurchaseOrderDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const today = useMemo(() => new Date(), []);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDoc(null);
    (async () => {
      try {
        // Lo pendiente del editor se guarda antes, para que el pedido coincida con lo que se ve.
        await Promise.all([flushFurnitureSaves(), flushCutSettingsSave()]);
        // El flush no rechaza: un guardado fallido solo se ve en el estado de la cola.
        if (useAppStore.getState().furnitureSave.status === 'error') {
          throw new Error('No se pudieron guardar los cambios. Reintentá antes de armar el pedido.');
        }
        const order = await api.getProjectPurchaseOrder(projectId);
        if (!cancelled) setDoc(order);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudo cargar el pedido.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, flushFurnitureSaves, flushCutSettingsSave]);

  if (!projectId) {
    return <p className="p-8 text-center text-sm text-ink-muted">Proyecto no válido.</p>;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted">
        Cargando pedido…
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p role="alert" className="text-sm text-red-600">
          {error ?? 'No se pudo cargar el pedido.'}
        </p>
        <Link to={`/project/${projectId}`} className="mt-4 inline-block text-sm text-accent underline">
          Volver al editor
        </Link>
      </div>
    );
  }

  const hasFurniture = doc.furnitureCount > 0;

  const exportCsv = () => {
    downloadCsv(purchaseOrderFileName(doc.projectName), purchaseOrderToCsv(doc));
  };

  return (
    <div className="purchaseorder-page mx-auto max-w-[1100px] bg-white px-6 py-8 text-ink">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        {hasFurniture ? (
          <>
            <Button variant="primary" onClick={() => window.print()}>
              Imprimir / Guardar PDF
            </Button>
            <Button variant="ghost" onClick={exportCsv}>
              Exportar CSV
            </Button>
          </>
        ) : null}
        <Link
          to={`/project/${projectId}`}
          className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-surface"
        >
          Volver al editor
        </Link>
      </div>

      <header className="mb-4 border-b border-black pb-3">
        <h1 className="text-xl font-semibold">Pedido de materiales · {doc.projectName}</h1>
        <p className="mt-1 text-sm">
          {formatDate(today)}
          {doc.businessName ? ` · ${doc.businessName}` : ''}
        </p>
      </header>

      {hasFurniture ? (
        <>
          {doc.groups.map((group, i) => (
            <PurchaseOrderSupplierCard
              key={group.supplier?.id ?? 'none'}
              doc={doc}
              groupIndex={i}
              projectId={projectId}
            />
          ))}
          <p className="text-right text-base font-semibold" data-purchaseorder-total>
            Total del pedido: {formatArs(Number(doc.total))}
          </p>
        </>
      ) : (
        <p className="text-sm">El proyecto no tiene muebles.</p>
      )}
    </div>
  );
}
