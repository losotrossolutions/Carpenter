import { useEffect, useMemo, useRef, useState } from 'react';
import { remnantChoices } from '@core/stock';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { sizeMmText } from '@/lib/cutLayoutBudget';
import { consumptionLines } from '@/lib/stockConsumption';
import type { ProjectCutLayout, PurchaseOrderDocument, RemnantToSave } from '@/services/types';

type Props = {
  layout: ProjectCutLayout;
  order: PurchaseOrderDocument;
  /** Descuenta; si rechaza, el cuadro muestra el mensaje y queda abierto. */
  onConfirm: (remnants: RemnantToSave[]) => Promise<void>;
  onClose: () => void;
};

/** Lo que se va a descontar del stock y qué sobrantes del plan se guardan como retazos. */
export function StockConsumptionDialog({ layout, order, onConfirm, onClose }: Props) {
  const lines = useMemo(() => consumptionLines(layout, order), [layout, order]);
  const choices = useMemo(() => remnantChoices(layout), [layout]);
  const [checked, setChecked] = useState(() => choices.map((c) => c.checked));
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const cancel = useRef<HTMLDivElement>(null);
  /** El botón que abrió el cuadro, para devolverle el foco al cerrar. */
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    cancel.current?.querySelector('button')?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [opener]);

  /** El click en el fondo cierra solo si también se apretó ahí (no al soltar una selección). */
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Mientras descuenta no se cierra: la respuesta cierra el cuadro o muestra el error.
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const confirm = async () => {
    setSaving(true);
    setFailure(null);
    try {
      await onConfirm(choices.filter((_, i) => checked[i]));
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'No se pudo descontar el stock.');
      setSaving(false);
    }
  };

  const materialName = (id: string) =>
    layout.groups.find((g) => g.materialId === id)?.materialName ?? '—';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 print:hidden"
      onMouseDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={() => {
        if (pressedBackdrop.current && !saving) onClose();
      }}
    >
      <Card
        role="dialog"
        aria-modal="true"
        aria-label="Descontar del stock"
        className="max-h-[80vh] w-full max-w-md overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-sm font-semibold text-ink">Descontar del stock</h2>

        {lines.length > 0 ? (
          <ul className="mt-3 space-y-1 text-sm" data-stock-consumption-lines>
            {lines.map((line) => (
              <li key={line.key}>
                <span className="font-medium">{line.name}:</span> {line.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm">El plan no toma nada del stock.</p>
        )}

        <h3 className="mt-4 text-sm font-semibold text-ink">Sobrantes a guardar como retazos</h3>
        {choices.length > 0 ? (
          <ul className="mt-2 space-y-1 text-sm" data-stock-remnants>
            {choices.map((choice, i) => (
              <li key={i}>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked[i]}
                    disabled={saving}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setChecked((list) => list.map((value, j) => (j === i ? next : value)));
                    }}
                  />
                  {materialName(choice.materialId)} · placa {choice.sheetIndex}:{' '}
                  {sizeMmText(choice.lengthM, choice.widthM)} mm
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-muted">El plan no deja sobrantes para guardar.</p>
        )}

        {failure ? (
          <p className="mt-3 text-sm text-red-600" role="alert">
            {failure}
          </p>
        ) : null}
        <div ref={cancel} className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" disabled={saving} onClick={() => void confirm()}>
            {saving ? 'Descontando…' : 'Descontar'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
