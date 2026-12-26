import type { ClientQuoteDocumentStrings } from '@core/clientQuote';
import { DRAWING_BOX_MM } from '@core/furnitureDrawing';
import { formatDate } from '@/lib/formatDate';
import { formatArs } from '@/lib/formatMoney';
import { svgDataUrl, svgFitMm } from '@/lib/svgDataUrl';

type Props = {
  document: ClientQuoteDocumentStrings;
  /** Muestra la marca ANULADO. */
  voided?: boolean;
};

function ars(text: string): string {
  return formatArs(Number(text));
}

function percent(fraction: number): string {
  return `${String(Math.round(fraction * 1e6) / 1e4).replace('.', ',')} %`;
}

/** Dibujo de un mueble, dentro de `DRAWING_BOX_MM` en pantalla y en papel. */
function Drawing({ svg, alt }: { svg: string; alt: string }) {
  const { width, height } = DRAWING_BOX_MM;
  const size = svgFitMm(svg, width, height);
  return (
    <img
      src={svgDataUrl(svg)}
      alt={alt}
      className="max-w-none shrink-0 object-contain"
      style={{ width: `${size?.widthMm ?? width}mm`, height: `${size?.heightMm ?? height}mm` }}
    />
  );
}

/** Presupuesto para el cliente, listo para imprimir en A4. */
export function ClientQuoteDocumentView({ document: doc, voided = false }: Props) {
  const { business, client, conditions } = doc;
  const clientLines = [client.name, client.phone, client.email, client.address].filter(Boolean);
  const hasDiscount = doc.discountPct > 0;
  const hasVat = doc.vatRate > 0;
  return (
    <article className="relative mx-auto w-full max-w-[210mm] space-y-6 border border-surface-border bg-white p-8 text-sm text-ink print:max-w-none print:border-0 print:p-0">
      {voided ? (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          aria-hidden
        >
          <span className="-rotate-12 rounded border-4 border-red-600/60 px-6 py-2 text-6xl font-bold uppercase tracking-widest text-red-600/60">
            Anulado
          </span>
        </div>
      ) : null}

      <header className="flex items-start justify-between gap-6">
        <div className="flex items-start gap-4">
          {business.logoDataUrl ? (
            <img
              src={business.logoDataUrl}
              alt="Logo del taller"
              className="max-h-20 max-w-[10rem] object-contain"
            />
          ) : null}
          <div>
            <h1 className="text-lg font-semibold">{business.name}</h1>
            {business.taxId ? <p className="text-ink-muted">CUIT/CUIL {business.taxId}</p> : null}
            {business.address ? <p className="text-ink-muted">{business.address}</p> : null}
            {business.phone ? <p className="text-ink-muted">{business.phone}</p> : null}
            {business.email ? <p className="text-ink-muted">{business.email}</p> : null}
          </div>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">
            Presupuesto{doc.number !== null ? ` N° ${doc.number}` : ''}
          </p>
          {doc.number === null ? (
            <p className="text-xs uppercase tracking-wide text-ink-muted">Vista previa</p>
          ) : null}
          <p className="text-ink-muted">
            Fecha: {doc.issuedAt ? formatDate(doc.issuedAt) : formatDate(new Date().toISOString())}
          </p>
          <p className="text-ink-muted">Válido hasta: {formatDate(doc.validUntil)}</p>
        </div>
      </header>

      <section>
        <h2 className="text-xs font-medium uppercase tracking-wide text-ink-muted">Cliente</h2>
        {clientLines.length > 0 ? (
          clientLines.map((l) => <p key={l}>{l}</p>)
        ) : (
          <p className="text-ink-muted">Sin datos del cliente</p>
        )}
        <p className="mt-2 text-ink-muted">Proyecto: {doc.projectName}</p>
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-surface-border text-left text-xs uppercase tracking-wide text-ink-muted">
            <th className="py-2 pr-2 font-medium">Descripción</th>
            <th className="py-2 pl-2 text-right font-medium">Importe</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l) => (
            <tr key={l.furnitureId} className="border-b border-surface-border align-top">
              <td className="py-2 pr-2">
                {l.drawings ? (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-[10rem] flex-1">
                      <p className="font-medium">{l.description}</p>
                      {l.detail ? <p className="text-xs text-ink-muted">{l.detail}</p> : null}
                    </div>
                    <Drawing svg={l.drawings.elevation} alt={`Vista de frente de ${l.description}`} />
                    {l.drawings.isometric ? (
                      <Drawing
                        svg={l.drawings.isometric}
                        alt={`Vista en perspectiva de ${l.description}`}
                      />
                    ) : null}
                  </div>
                ) : (
                  <>
                    <p className="font-medium">{l.description}</p>
                    {l.detail ? <p className="text-xs text-ink-muted">{l.detail}</p> : null}
                  </>
                )}
              </td>
              <td className="py-2 pl-2 text-right tabular-nums">{ars(l.amount)}</td>
            </tr>
          ))}
          {doc.extras.map((e) => (
            <tr key={e.id} className="border-b border-surface-border align-top">
              <td className="py-2 pr-2">{e.description}</td>
              <td className="py-2 pl-2 text-right tabular-nums">{ars(e.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ml-auto w-full max-w-xs space-y-1">
        <div className="flex justify-between">
          <dt className="text-ink-muted">Subtotal</dt>
          <dd className="tabular-nums">{ars(doc.subtotal)}</dd>
        </div>
        {hasDiscount ? (
          <div className="flex justify-between">
            <dt className="text-ink-muted">Descuento ({percent(doc.discountPct)})</dt>
            <dd className="tabular-nums">− {ars(doc.discount)}</dd>
          </div>
        ) : null}
        {hasVat ? (
          <div className="flex justify-between">
            <dt className="text-ink-muted">IVA ({percent(doc.vatRate)})</dt>
            <dd className="tabular-nums">{ars(doc.vat)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-surface-border pt-1 text-base font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{ars(doc.total)}</dd>
        </div>
        {hasVat ? null : <p className="text-right text-xs text-ink-muted">Precios finales</p>}
      </dl>

      {conditions.paymentTerms || conditions.deliveryTerms || conditions.notes ? (
        <section className="space-y-3 text-xs">
          {conditions.paymentTerms ? (
            <div>
              <h2 className="font-medium uppercase tracking-wide text-ink-muted">Forma de pago</h2>
              <p className="whitespace-pre-line">{conditions.paymentTerms}</p>
            </div>
          ) : null}
          {conditions.deliveryTerms ? (
            <div>
              <h2 className="font-medium uppercase tracking-wide text-ink-muted">
                Plazo de entrega
              </h2>
              <p className="whitespace-pre-line">{conditions.deliveryTerms}</p>
            </div>
          ) : null}
          {conditions.notes ? (
            <div>
              <h2 className="font-medium uppercase tracking-wide text-ink-muted">Notas</h2>
              <p className="whitespace-pre-line">{conditions.notes}</p>
            </div>
          ) : null}
        </section>
      ) : null}
    </article>
  );
}
