import { useCallback, useState } from 'react';
import { Button } from '@/components/Button';
import { StockConsumptionDialog } from '@/components/StockConsumptionDialog';
import { formatDate } from '@/lib/formatDate';
import { planChanged, skippedStockTexts } from '@/lib/stockConsumption';
import { ApiError } from '@/services/errors';
import type {
  Material,
  ProjectCutLayout,
  PurchaseOrderDocument,
  RemnantToSave,
  StockConsumption,
} from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

export type StockPlan = { layout: ProjectCutLayout; order: PurchaseOrderDocument };

type Props = {
  projectId: string;
  /** null = sin descontar. */
  consumption: StockConsumption | null;
  layout: ProjectCutLayout;
  /** Pedido del mismo plan; hace falta con un descuento hecho para saber si cambió. */
  order: PurchaseOrderDocument | null;
  materials: Material[];
  disabled?: boolean;
  /** Espera los guardados y vuelve a pedir plan y pedido; null si ya se pidió otra cosa. */
  onLoadPlan: () => Promise<StockPlan | null>;
  /** Vuelve a pedir lo que la página muestra. */
  onChanged: () => Promise<void>;
};

function errorText(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

const isConflict = (e: unknown) => e instanceof ApiError && e.status === 409;

/** Botón para descontar el stock del proyecto o, ya descontado, su fecha y cómo deshacerlo. */
export function StockConsumptionPanel({
  projectId,
  consumption,
  layout,
  order,
  materials,
  disabled,
  onLoadPlan,
  onChanged,
}: Props) {
  const consumeStock = useAppStore((s) => s.consumeStock);
  const undoStock = useAppStore((s) => s.undoStock);
  /** Plan y pedido del cuadro abierto; null = cerrado. */
  const [dialog, setDialog] = useState<StockPlan | null>(null);
  const [busy, setBusy] = useState<'opening' | 'undoing' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const close = useCallback(() => setDialog(null), []);

  const reloadPage = async () => {
    try {
      await onChanged();
    } catch (e) {
      setError(errorText(e, 'No se pudo volver a cargar el plan.'));
    }
  };

  // El botón no se deshabilita mientras abre: perdería el foco que el cuadro le devuelve al cerrar.
  const open = async () => {
    if (busy) return;
    setBusy('opening');
    setError(null);
    setSkipped([]);
    try {
      setDialog(await onLoadPlan());
    } catch (e) {
      setError(errorText(e, 'No se pudo cargar el plan.'));
    } finally {
      setBusy(null);
    }
  };

  const consume = async (remnants: RemnantToSave[]) => {
    try {
      await consumeStock(projectId, remnants);
    } catch (e) {
      if (!isConflict(e)) throw e;
      setDialog(null);
      setError('El stock cambió o ya estaba descontado. Revisá el plan y probá de nuevo.');
      await reloadPage();
      return;
    }
    setDialog(null);
    await reloadPage();
  };

  const undo = async () => {
    if (!consumption || busy) return;
    if (!window.confirm('¿Deshacer el descuento? Lo descontado vuelve al stock.')) return;
    setBusy('undoing');
    setError(null);
    setSkipped([]);
    try {
      const result = await undoStock(projectId);
      const { edgeBandings, hardware } = useAppStore.getState();
      setSkipped(
        skippedStockTexts(result.skipped, consumption, { materials, edgeBandings, hardware }),
      );
      await reloadPage();
    } catch (e) {
      if (isConflict(e)) {
        setError('El descuento o el stock cambiaron. Revisá el plan y probá de nuevo.');
        await reloadPage();
      } else {
        setError(errorText(e, 'No se pudo deshacer el descuento.'));
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-3 print:hidden" data-stock-consumption>
      {consumption ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p data-stock-consumed-at>
            Stock descontado el {formatDate(consumption.consumedAt)}
          </p>
          <Button variant="ghost" disabled={disabled || busy !== null} onClick={() => void undo()}>
            {busy === 'undoing' ? 'Deshaciendo…' : 'Deshacer descuento'}
          </Button>
        </div>
      ) : (
        <Button
          variant="ghost"
          disabled={disabled || layout.groups.length === 0}
          aria-busy={busy === 'opening'}
          onClick={() => void open()}
        >
          Descontar del stock
        </Button>
      )}
      {consumption && order && planChanged(consumption, layout, order) ? (
        <p role="alert" className="mt-2 text-sm text-red-600" data-stock-plan-changed>
          El plan ya no coincide con lo descontado: cambiaron los muebles o los ajustes después de
          descontar.
        </p>
      ) : null}
      {skipped.length > 0 ? (
        <div role="status" className="mt-2 text-sm" data-stock-skipped>
          <p className="font-semibold">Se deshizo el descuento, salvo esto:</p>
          <ul className="mt-1 list-disc pl-5">
            {skipped.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-600" data-stock-consumption-error>
          {error}
        </p>
      ) : null}
      {dialog && !consumption ? (
        <StockConsumptionDialog
          layout={dialog.layout}
          order={dialog.order}
          onConfirm={consume}
          onClose={close}
        />
      ) : null}
    </div>
  );
}
