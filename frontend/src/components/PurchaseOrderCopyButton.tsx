import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/Button';

/** Cuánto se ve el aviso «Copiado». */
const COPIED_MS = 3_000;

type Props = {
  /** Mensaje para el proveedor, en texto plano. */
  message: string;
  supplierName: string;
};

/** Copia el mensaje al portapapeles; si el navegador no deja, lo muestra para copiarlo a mano. */
export function PurchaseOrderCopyButton({ message, supplierName }: Props) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const timer = useRef<number>();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    window.clearTimeout(timer.current);
    try {
      // Sin contexto seguro no hay `navigator.clipboard`: cae en el mismo cuadro.
      await navigator.clipboard.writeText(message);
      setManual(false);
      setCopied(true);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setCopied(false);
      setManual(true);
    }
  };

  return (
    <div className="print:hidden" data-purchaseorder-copy>
      <div className="flex items-center gap-2">
        <Button variant="ghost" onClick={() => void copy()}>
          Copiar mensaje
        </Button>
        <span className="text-sm text-ink-muted" role="status" aria-live="polite">
          {copied ? 'Copiado' : ''}
        </span>
      </div>
      {manual ? (
        <label className="mt-2 block text-sm">
          No se pudo copiar. Seleccioná el texto y copialo a mano.
          <textarea
            readOnly
            autoFocus
            aria-label={`Mensaje para ${supplierName}`}
            className="mt-1 w-full rounded-lg border border-surface-border p-2 font-mono text-xs"
            rows={message.split('\n').length + 1}
            value={message}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      ) : null}
    </div>
  );
}
