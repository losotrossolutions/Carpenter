import { buildCutList, edgeBandingMeters } from './cutList';
import { furnitureDisplayNames } from './cutLayout';
import { calculateFurnitureCost, roundMoney } from './cost';
import { hardwareList } from './hardware';
import {
  furnitureDrawings,
  type FurnitureDrawings,
  type QuoteDrawingsSetting,
} from './furnitureDrawing';
import type { FurnitureCatalog, FurnitureModule } from './types';

export type QuoteExtra = { id: string; description: string; amount: number };

/** Ajustes del proyecto: ausente o null = el valor del taller. */
export type QuoteSettings = {
  marginPct?: number | null;
  discountPct?: number | null;
  vatRate?: number | null;
  laborRatePerHour?: number | null;
  validityDays?: number | null;
  paymentTerms?: string | null;
  deliveryTerms?: string | null;
  notes?: string | null;
  extras?: QuoteExtra[];
  /** Dibujos del mueble en el presupuesto. */
  drawings?: QuoteDrawingsSetting | null;
};

/** Límites de los ajustes del presupuesto: los usan la normalización, los DTOs y la UI. */
export const QUOTE_LIMITS = {
  marginPct: { min: 0, max: 5 },
  discountPct: { min: 0, max: 1 },
  vatRate: { min: 0, max: 0.3 },
  laborRatePerHour: { min: 0, max: 10_000_000 },
  validityDays: { min: 1, max: 365 },
  /** minutesPerPiece, minutesPerEdgeMeter y minutesPerHardware. */
  minutesPerUnit: { min: 0, max: 600 },
  laborMinutesOverride: { min: 0, max: 100_000 },
  extraAmount: { min: 0, max: 100_000_000 },
  extras: { max: 30 },
  /** Descripción de un extra (caracteres). */
  extraDescription: { min: 1, max: 120 },
  /** Forma de pago, plazo de entrega y notas (caracteres). */
  conditionsText: { max: 2_000 },
  /** Logo del taller ya decodificado (bytes). */
  logoBytes: { max: 300 * 1024 },
};

/** Minutos de trabajo por unidad. */
export type LaborRates = {
  minutesPerPiece: number;
  minutesPerEdgeMeter: number;
  minutesPerHardware: number;
};

/** Valores por defecto del taller que usa el presupuesto. */
export type BusinessDefaults = LaborRates & {
  laborRatePerHour: number;
  marginPct: number;
  vatRate: number;
  validityDays: number;
  paymentTerms: string | null;
  deliveryTerms: string | null;
  drawings: QuoteDrawingsSetting;
};

/** Ajustes ya resueltos contra los del taller. */
export type ResolvedQuoteSettings = {
  marginPct: number;
  discountPct: number;
  vatRate: number;
  laborRatePerHour: number;
  validityDays: number;
  paymentTerms: string | null;
  deliveryTerms: string | null;
  notes: string | null;
  extras: QuoteExtra[];
  drawings: QuoteDrawingsSetting;
};

/** Ausente o null = valor del taller; un 0 es un 0. El descuento del taller es 0. */
export function resolveQuoteSettings(
  settings: QuoteSettings | null | undefined,
  defaults: BusinessDefaults,
): ResolvedQuoteSettings {
  const s = settings ?? {};
  return {
    marginPct: s.marginPct ?? defaults.marginPct,
    discountPct: s.discountPct ?? 0,
    vatRate: s.vatRate ?? defaults.vatRate,
    laborRatePerHour: s.laborRatePerHour ?? defaults.laborRatePerHour,
    validityDays: s.validityDays ?? defaults.validityDays,
    paymentTerms: s.paymentTerms ?? defaults.paymentTerms,
    deliveryTerms: s.deliveryTerms ?? defaults.deliveryTerms,
    notes: s.notes ?? null,
    extras: s.extras ?? [],
    drawings: s.drawings ?? defaults.drawings,
  };
}

export type LaborEstimate = {
  pieces: number;
  edgeMeters: number;
  hardwareUnits: number;
  minutes: number;
};

/**
 * Estimación de mano de obra: piezas del despiece, metros de canto y unidades de herraje por sus
 * minutos. Los minutos no se redondean; los metros de canto sí, a 0,1 mm (ruido de coma flotante).
 */
export function estimateLaborMinutes(
  mod: FurnitureModule,
  catalog: FurnitureCatalog,
  rates: LaborRates,
): LaborEstimate {
  const cut = buildCutList(mod, catalog);
  const edgeMeters = Math.round(cut.reduce((s, p) => s + edgeBandingMeters(p), 0) * 1e4) / 1e4;
  const hardwareUnits = hardwareList(mod, catalog).reduce((s, h) => s + h.qty, 0);
  const minutes =
    cut.length * rates.minutesPerPiece +
    edgeMeters * rates.minutesPerEdgeMeter +
    hardwareUnits * rates.minutesPerHardware;
  return { pieces: cut.length, edgeMeters, hardwareUnits, minutes };
}

/** Minutos del mueble: el override si no es null o undefined; si no, la estimación. */
export function furnitureLaborMinutes(
  estimate: Pick<LaborEstimate, 'minutes'>,
  override: number | null | undefined,
): number {
  return override ?? estimate.minutes;
}

/** Costo de mano de obra sin redondear: minutos / 60 × tarifa por hora. */
export function laborCost(minutes: number, ratePerHour: number): number {
  return (minutes / 60) * ratePerHour;
}

export type ClientQuoteFurnitureInput = {
  id: string;
  description: string;
  detail: string;
  /** Costo de materiales sin redondear. */
  materialsCost: number;
  laborMinutes: number;
  /** Dibujos del mueble; ausente si el presupuesto no los lleva. */
  drawings?: FurnitureDrawings;
};

export type ClientQuoteLine = {
  furnitureId: string;
  description: string;
  detail: string;
  amount: number;
  drawings?: FurnitureDrawings;
};

export type ClientQuoteTotals = {
  lines: ClientQuoteLine[];
  extras: QuoteExtra[];
  subtotal: number;
  discount: number;
  net: number;
  vat: number;
  total: number;
  internal: {
    materialsCost: number;
    laborCost: number;
    laborMinutes: number;
    profit: number;
    marginOnPricePct: number;
  };
};

/** Presupuesto del cliente: cada línea se redondea al centavo y el subtotal suma las redondeadas. */
export function computeClientQuote(input: {
  furniture: readonly ClientQuoteFurnitureInput[];
  settings: ResolvedQuoteSettings;
}): ClientQuoteTotals {
  const { settings } = input;
  let materialsCost = 0;
  let labor = 0;
  let laborMinutes = 0;
  const lines: ClientQuoteLine[] = input.furniture.map((f) => {
    const fLabor = laborCost(f.laborMinutes, settings.laborRatePerHour);
    materialsCost += f.materialsCost;
    labor += fLabor;
    laborMinutes += f.laborMinutes;
    return {
      furnitureId: f.id,
      description: f.description,
      detail: f.detail,
      amount: roundMoney((f.materialsCost + fLabor) * (1 + settings.marginPct)),
      ...(f.drawings && { drawings: f.drawings }),
    };
  });
  const linesSum = lines.reduce((s, l) => s + l.amount, 0);
  const extras = settings.extras.map((e) => ({ ...e }));
  const subtotal = roundMoney(linesSum + extras.reduce((s, e) => s + e.amount, 0));
  const discount = roundMoney(subtotal * settings.discountPct);
  const net = roundMoney(subtotal - discount);
  const vat = roundMoney(net * settings.vatRate);
  const profit = linesSum - (materialsCost + labor);
  return {
    lines,
    extras,
    subtotal,
    discount,
    net,
    vat,
    total: roundMoney(net + vat),
    internal: {
      materialsCost,
      laborCost: labor,
      laborMinutes,
      profit,
      marginOnPricePct: linesSum > 0 ? (profit / linesSum) * 100 : 0,
    },
  };
}

function cm(m: number): string {
  return String(Math.round(m * 1000) / 10).replace('.', ',');
}

/** Detalle del mueble para el cliente: "60 × 80 × 50 cm · Melamina blanca · 2 puertas". */
export function furnitureQuoteDetail(mod: FurnitureModule, catalog: FurnitureCatalog): string {
  const parts = [`${cm(mod.width)} × ${cm(mod.height)} × ${cm(mod.depth)} cm`];
  const materialId = mod.materialConfig?.defaultMaterialId;
  const material = catalog.boards.find((b) => b.id === materialId);
  if (material) parts.push(material.name);
  const zones = Object.values(mod.fronts ?? {}).flat();
  const doors = zones.filter((z) => z.kind === 'door').length;
  const drawers = zones.filter((z) => z.kind === 'drawer').length;
  if (doors > 0) parts.push(`${doors} ${doors === 1 ? 'puerta' : 'puertas'}`);
  if (drawers > 0) parts.push(`${drawers} ${drawers === 1 ? 'cajón' : 'cajones'}`);
  return parts.join(' · ');
}

/** Nombre del mueble para el documento (el propio o el de su plantilla). */
export function furnitureQuoteNames(modules: readonly FurnitureModule[]): Record<string, string> {
  return furnitureDisplayNames(modules);
}

export type ClientQuoteDocument = {
  /** null en la vista previa. */
  number: number | null;
  /** ISO; null en la vista previa. */
  issuedAt: string | null;
  validUntil: string;
  business: {
    name: string;
    taxId: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    logoDataUrl: string | null;
  };
  client: {
    name: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  projectName: string;
  lines: ClientQuoteLine[];
  extras: QuoteExtra[];
  subtotal: number;
  discountPct: number;
  discount: number;
  net: number;
  vatRate: number;
  vat: number;
  total: number;
  conditions: {
    paymentTerms: string | null;
    deliveryTerms: string | null;
    notes: string | null;
  };
};

/** Documento con los importes como strings con 2 decimales y las tasas como números. */
export type ClientQuoteDocumentStrings = Omit<
  ClientQuoteDocument,
  'lines' | 'extras' | 'subtotal' | 'discount' | 'net' | 'vat' | 'total'
> & {
  lines: (Omit<ClientQuoteLine, 'amount'> & { amount: string })[];
  extras: { id: string; description: string; amount: string }[];
  subtotal: string;
  discount: string;
  net: string;
  vat: string;
  total: string;
};

function money2(n: number): string {
  return roundMoney(n).toFixed(2);
}

/** Pasa los importes del documento a strings con 2 decimales (como responde la API). */
export function clientQuoteDocumentToStrings(doc: ClientQuoteDocument): ClientQuoteDocumentStrings {
  return {
    ...doc,
    lines: doc.lines.map((l) => ({ ...l, amount: money2(l.amount) })),
    extras: doc.extras.map((e) => ({ ...e, amount: money2(e.amount) })),
    subtotal: money2(doc.subtotal),
    discount: money2(doc.discount),
    net: money2(doc.net),
    vat: money2(doc.vat),
    total: money2(doc.total),
  };
}

/** Mano de obra de un mueble: la estimación, el override manual y los minutos usados. */
export type FurnitureLabor = LaborEstimate & {
  furnitureId: string;
  description: string;
  /** Minutos fijados a mano; null = se usa la estimación. */
  override: number | null;
};

/** Misma forma que `GET /projects/:id/client-quote`. */
export type ClientQuotePreview = {
  document: ClientQuoteDocumentStrings;
  /** Importes como strings con 2 decimales. */
  internal: {
    materialsCost: string;
    laborCost: string;
    laborMinutes: number;
    profit: string;
    marginOnPricePct: number;
  };
  labor: FurnitureLabor[];
};

/** Vista previa del presupuesto con los datos del cliente, sin pasar por la API. */
export function buildClientQuotePreview(input: {
  modules: readonly FurnitureModule[];
  catalog: FurnitureCatalog;
  business: ClientQuoteDocument['business'];
  defaults: BusinessDefaults;
  settings: QuoteSettings | null | undefined;
  client: ClientQuoteDocument['client'];
  projectName: string;
  /** Minutos fijados a mano por id de mueble. */
  overrides: Readonly<Record<string, number | null | undefined>>;
  baseDate: Date;
}): ClientQuotePreview {
  const { modules, catalog, defaults } = input;
  const settings = resolveQuoteSettings(input.settings, defaults);
  const names = furnitureQuoteNames(modules);
  const labor: FurnitureLabor[] = [];
  const furniture = modules.map((mod) => {
    const estimate = estimateLaborMinutes(mod, catalog, defaults);
    const override = input.overrides[mod.id] ?? null;
    labor.push({ ...estimate, furnitureId: mod.id, description: names[mod.id], override });
    return {
      id: mod.id,
      description: names[mod.id],
      detail: furnitureQuoteDetail(mod, catalog),
      materialsCost: calculateFurnitureCost(mod, catalog).total,
      laborMinutes: furnitureLaborMinutes(estimate, override),
      drawings: furnitureDrawings(mod, catalog, settings.drawings),
    };
  });
  const totals = computeClientQuote({ furniture, settings });
  const document = buildClientQuoteDocument({
    number: null,
    issuedAt: null,
    baseDate: input.baseDate,
    business: input.business,
    client: input.client,
    projectName: input.projectName,
    totals,
    settings,
  });
  const { internal } = totals;
  return {
    document: clientQuoteDocumentToStrings(document),
    internal: {
      materialsCost: money2(internal.materialsCost),
      laborCost: money2(internal.laborCost),
      // Sin el ruido de coma flotante de la suma.
      laborMinutes: Math.round(internal.laborMinutes * 1e6) / 1e6,
      profit: money2(internal.profit),
      marginOnPricePct: internal.marginOnPricePct,
    },
    labor,
  };
}

/** Arma el documento. `baseDate` es la fecha de emisión (o la de hoy en la vista previa). */
export function buildClientQuoteDocument(input: {
  number: number | null;
  issuedAt: string | null;
  baseDate: Date;
  business: ClientQuoteDocument['business'];
  client: ClientQuoteDocument['client'];
  projectName: string;
  totals: ClientQuoteTotals;
  settings: ResolvedQuoteSettings;
}): ClientQuoteDocument {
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
    lines: totals.lines,
    extras: totals.extras,
    subtotal: totals.subtotal,
    discountPct: settings.discountPct,
    discount: totals.discount,
    net: totals.net,
    vatRate: settings.vatRate,
    vat: totals.vat,
    total: totals.total,
    conditions: {
      paymentTerms: settings.paymentTerms,
      deliveryTerms: settings.deliveryTerms,
      notes: settings.notes,
    },
  };
}
