import { useState } from 'react';
import { QUOTE_LIMITS, type FurnitureLabor, type LaborRates } from '@core/clientQuote';
import { Card } from '@/components/Card';
import { formatNumber, laborBreakdownText, parseNumber } from '@/lib/quoteForm';

type RowProps = {
  labor: FurnitureLabor;
  rates: LaborRates;
  onChange: (furnitureId: string, minutes: number | null) => void;
};

function LaborRow({ labor, rates, onChange }: RowProps) {
  const [text, setText] = useState(labor.override === null ? '' : formatNumber(labor.override));
  const [valid, setValid] = useState(true);
  return (
    <tr className="border-b border-surface-border">
      <td className="py-2 pr-2">{labor.description}</td>
      <td
        className="cursor-help py-2 px-2 text-right tabular-nums"
        title={laborBreakdownText(labor, rates)}
      >
        {formatNumber(Math.round(labor.minutes * 10) / 10)}
      </td>
      <td className="py-2 pl-2">
        <input
          aria-label={`Minutos de ${labor.description}`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="Estimado"
          value={text}
          className={`w-24 rounded-lg border bg-white px-2 py-1 text-right text-sm outline-none focus:ring-2 focus:ring-accent ${
            valid ? 'border-surface-border' : 'border-red-500'
          }`}
          onChange={(e) => {
            const v = e.target.value;
            setText(v);
            if (v.trim() === '') {
              setValid(true);
              onChange(labor.furnitureId, null);
              return;
            }
            const n = parseNumber(v, QUOTE_LIMITS.laborMinutesOverride);
            setValid(n !== null);
            if (n !== null) onChange(labor.furnitureId, n);
          }}
        />
      </td>
    </tr>
  );
}

type Props = {
  labor: FurnitureLabor[];
  rates: LaborRates;
  onChange: (furnitureId: string, minutes: number | null) => void;
};

/** Minutos de mano de obra por mueble: la estimación y un campo para fijarlos a mano. */
export function QuoteLaborTable({ labor, rates, onChange }: Props) {
  return (
    <Card className="print:hidden">
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">Mano de obra por mueble</h2>
        {labor.length === 0 ? (
          <p className="text-sm text-ink-muted">El proyecto no tiene muebles.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-border text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="py-1 pr-2 font-medium">Mueble</th>
                <th className="py-1 px-2 text-right font-medium">Estimado (min)</th>
                <th className="py-1 pl-2 font-medium">Minutos fijados</th>
              </tr>
            </thead>
            <tbody>
              {labor.map((l) => (
                <LaborRow key={l.furnitureId} labor={l} rates={rates} onChange={onChange} />
              ))}
            </tbody>
          </table>
        )}
        <p className="text-xs text-ink-muted">
          Dejá el campo vacío para usar la estimación. Pasá el mouse por los minutos para ver el
          desglose.
        </p>
      </div>
    </Card>
  );
}
