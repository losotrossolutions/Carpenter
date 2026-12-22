import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/Button';
import { ClientQuoteDocumentView } from '@/components/ClientQuoteDocumentView';
import { errMessage } from '@/lib/errMessage';
import * as api from '@/services/api';
import type { IssuedQuote } from '@/services/types';

/** Presupuesto emitido: solo el documento congelado, para imprimir o anular. */
export function IssuedQuotePage() {
  const { issuedQuoteId } = useParams<{ issuedQuoteId: string }>();
  const [quote, setQuote] = useState<IssuedQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!issuedQuoteId) return;
    let cancelled = false;
    setQuote(null);
    setError(null);
    api
      .getIssuedQuote(issuedQuoteId)
      .then((q) => {
        if (!cancelled) setQuote(q);
      })
      .catch((e) => {
        if (!cancelled) setError(errMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [issuedQuoteId]);

  const voidQuote = async () => {
    if (!quote || busy || quote.voidedAt) return;
    if (!window.confirm(`¿Anular el presupuesto N° ${quote.number}? No se puede deshacer.`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setQuote(await api.voidIssuedQuote(quote.id));
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const voided = quote ? quote.voidedAt !== null : false;

  return (
    <div className="clientquote-page mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          {quote ? (
            <Link
              to={`/project/${quote.projectId}/presupuesto`}
              className="text-xs font-medium uppercase tracking-wide text-accent hover:underline"
            >
              ← Volver al presupuesto
            </Link>
          ) : null}
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Presupuesto emitido{quote ? ` N° ${quote.number}` : ''}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={() => window.print()} disabled={!quote}>
            Imprimir / Guardar PDF
          </Button>
          <Button variant="danger" onClick={() => void voidQuote()} disabled={!quote || voided || busy}>
            Anular
          </Button>
        </div>
      </header>

      {error ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 print:hidden">
          {error}
        </p>
      ) : null}

      {quote ? (
        <ClientQuoteDocumentView document={quote.document} voided={voided} />
      ) : (
        <p className="text-sm text-ink-muted print:hidden">{error ? '' : 'Cargando…'}</p>
      )}
    </div>
  );
}
