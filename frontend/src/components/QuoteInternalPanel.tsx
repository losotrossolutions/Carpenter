import type { ClientQuotePreview } from '@core/clientQuote';
import { Card } from '@/components/Card';
import { formatArs } from '@/lib/formatMoney';

type Props = {
  internal: ClientQuotePreview['internal'];
  laborRatePerHour: number;
};

function pct(n: number): string {
  return `${(Math.round(n * 10) / 10).toString().replace('.', ',')} %`;
}

/** Costos y ganancia del taller: no sale en el documento ni al imprimir. */
export function QuoteInternalPanel({ internal, laborRatePerHour }: Props) {
  const rows: [string, string][] = [
    ['Materiales', formatArs(Number(internal.materialsCost))],
    ['Mano de obra', formatArs(Number(internal.laborCost))],
    ['Ganancia', formatArs(Number(internal.profit))],
    ['Margen sobre el precio', pct(internal.marginOnPricePct)],
  ];
  return (
    <Card className="print:hidden">
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">Panel interno</h2>
        <p className="text-xs text-ink-muted">Solo para el taller: no aparece en el documento.</p>
        {laborRatePerHour === 0 ? (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            La tarifa por hora es 0: la mano de obra no se cobra y la ganancia sale incompleta.
          </p>
        ) : null}
        <dl className="space-y-1 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}
