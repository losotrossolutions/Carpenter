import { Prisma } from '@prisma/client';
import type {
  ClientQuoteDocument,
  LaborEstimate,
  LaborRates,
  QuoteExtra,
  ResolvedQuoteSettings,
} from '@core/clientQuote';

const ROUND = Prisma.Decimal.ROUND_HALF_UP;

/** Redondea al centavo (ROUND_HALF_UP). */
function money(v: Prisma.Decimal): Prisma.Decimal {
  return v.toDecimalPlaces(2, ROUND);
}

export type ClientQuoteFurnitureInputDecimal = {
  id: string;
  description: string;
  detail: string;
  /** Materials cost, unrounded. */
  materialsCost: Prisma.Decimal;
  laborMinutes: Prisma.Decimal;
};

export type ClientQuoteLineDecimal = {
  furnitureId: string;
  description: string;
  detail: string;
  amount: Prisma.Decimal;
};

export type ClientQuoteTotalsDecimal = {
  lines: ClientQuoteLineDecimal[];
  extras: QuoteExtra[];
  subtotal: Prisma.Decimal;
  discount: Prisma.Decimal;
  net: Prisma.Decimal;
  vat: Prisma.Decimal;
  total: Prisma.Decimal;
  internal: {
    materialsCost: Prisma.Decimal;
    laborCost: Prisma.Decimal;
    laborMinutes: Prisma.Decimal;
    profit: Prisma.Decimal;
    marginOnPricePct: number;
  };
};

/** Minutes of a furniture from the counts of the estimate, in Decimal (not rounded). */
export function laborMinutesDecimal(
  estimate: Pick<LaborEstimate, 'pieces' | 'edgeMeters' | 'hardwareUnits'>,
  rates: LaborRates,
): Prisma.Decimal {
  return new Prisma.Decimal(estimate.pieces)
    .mul(rates.minutesPerPiece)
    .add(new Prisma.Decimal(estimate.edgeMeters).mul(rates.minutesPerEdgeMeter))
    .add(new Prisma.Decimal(estimate.hardwareUnits).mul(rates.minutesPerHardware));
}

/** Client quote in Decimal: each line is rounded to the cent and the subtotal adds the rounded ones. */
export function computeClientQuoteDecimal(input: {
  furniture: readonly ClientQuoteFurnitureInputDecimal[];
  settings: ResolvedQuoteSettings;
}): ClientQuoteTotalsDecimal {
  const { settings } = input;
  const margin = new Prisma.Decimal(1).add(settings.marginPct);
  let materialsCost = new Prisma.Decimal(0);
  let labor = new Prisma.Decimal(0);
  let laborMinutes = new Prisma.Decimal(0);
  const lines = input.furniture.map((f) => {
    const fLabor = f.laborMinutes.div(60).mul(settings.laborRatePerHour);
    materialsCost = materialsCost.add(f.materialsCost);
    labor = labor.add(fLabor);
    laborMinutes = laborMinutes.add(f.laborMinutes);
    return {
      furnitureId: f.id,
      description: f.description,
      detail: f.detail,
      amount: money(f.materialsCost.add(fLabor).mul(margin)),
    };
  });
  const linesSum = lines.reduce((s, l) => s.add(l.amount), new Prisma.Decimal(0));
  const extras = settings.extras.map((e) => ({ ...e }));
  const subtotal = money(
    extras.reduce((s, e) => s.add(new Prisma.Decimal(e.amount)), linesSum),
  );
  const discount = money(subtotal.mul(settings.discountPct));
  const net = money(subtotal.sub(discount));
  const vat = money(net.mul(settings.vatRate));
  const profit = linesSum.sub(materialsCost.add(labor));
  return {
    lines,
    extras,
    subtotal,
    discount,
    net,
    vat,
    total: money(net.add(vat)),
    internal: {
      materialsCost,
      laborCost: labor,
      laborMinutes,
      profit,
      marginOnPricePct: linesSum.gt(0) ? profit.div(linesSum).mul(100).toNumber() : 0,
    },
  };
}

/** Document with the amounts as strings with 2 decimals and the rates as numbers. */
export type ClientQuoteDocumentStrings = Omit<
  ClientQuoteDocument,
  'lines' | 'extras' | 'subtotal' | 'discount' | 'net' | 'vat' | 'total'
> & {
  lines: { furnitureId: string; description: string; detail: string; amount: string }[];
  extras: { id: string; description: string; amount: string }[];
  subtotal: string;
  discount: string;
  net: string;
  vat: string;
  total: string;
};

/** Builds the document; `baseDate` is the issue date (or today in the preview). */
export function buildClientQuoteDocument(input: {
  number: number | null;
  issuedAt: string | null;
  baseDate: Date;
  business: ClientQuoteDocument['business'];
  client: ClientQuoteDocument['client'];
  projectName: string;
  totals: ClientQuoteTotalsDecimal;
  settings: ResolvedQuoteSettings;
}): ClientQuoteDocumentStrings {
  const { totals, settings } = input;
  const validUntil = new Date(input.baseDate.getTime());
  validUntil.setUTCDate(validUntil.getUTCDate() + settings.validityDays);
  return {
    number: input.number,
    issuedAt: input.issuedAt,
    validUntil: validUntil.toISOString(),
    business: input.business,
    client: input.client,
    projectName: input.projectName,
    lines: totals.lines.map((l) => ({ ...l, amount: l.amount.toFixed(2) })),
    extras: totals.extras.map((e) => ({
      ...e,
      amount: new Prisma.Decimal(e.amount).toFixed(2),
    })),
    subtotal: totals.subtotal.toFixed(2),
    discountPct: settings.discountPct,
    discount: totals.discount.toFixed(2),
    net: totals.net.toFixed(2),
    vatRate: settings.vatRate,
    vat: totals.vat.toFixed(2),
    total: totals.total.toFixed(2),
    conditions: {
      paymentTerms: settings.paymentTerms,
      deliveryTerms: settings.deliveryTerms,
      notes: settings.notes,
    },
  };
}
