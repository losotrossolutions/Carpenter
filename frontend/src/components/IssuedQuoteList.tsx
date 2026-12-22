import { Link } from 'react-router-dom';
import { formatDate } from '@/lib/formatDate';
import { formatArs } from '@/lib/formatMoney';
import type { IssuedQuoteSummary } from '@/services/types';

type Props = {
  quotes: IssuedQuoteSummary[];
};

/** Presupuestos emitidos del proyecto, cada uno con enlace a su página. */
export function IssuedQuoteList({ quotes }: Props) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-ink">Emitidos</h2>
      {quotes.length === 0 ? (
        <p className="text-sm text-ink-muted">Todavía no se emitió ninguno.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {quotes.map((q) => (
            <li
              key={q.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-surface-border bg-white px-3 py-2"
            >
              <Link
                to={`/presupuestos/${q.id}`}
                className={q.voidedAt ? 'text-ink-muted line-through' : 'text-accent'}
              >
                N° {q.number} · {formatDate(q.issuedAt)} · {formatArs(Number(q.total))}
              </Link>
              {q.voidedAt ? (
                <span className="text-xs font-medium uppercase text-red-700">Anulado</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
