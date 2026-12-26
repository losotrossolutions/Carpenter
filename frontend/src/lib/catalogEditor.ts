import { CATALOG_LIMITS } from '@core/catalogLimits';
import type { HardwareKind, HardwareUnit, HingeDrilling, SlideDrilling } from '@core/types';
import { mmToM, mToMm } from '@/lib/cutLayoutSettings';
import { ApiError } from '@/services/errors';
import type {
  CatalogEntity,
  EdgeBandingInput,
  Hardware,
  HardwareInput,
  InUseConflict,
  MaterialInput,
  PriceChange,
  Supplier,
  SupplierInput,
} from '@/services/types';

/** El detalle del 409 «en uso», o null si el error es otra cosa. */
export function inUseConflictOf(e: unknown): InUseConflict | null {
  if (!(e instanceof ApiError) || e.status !== 409) return null;
  const data = e.data as Partial<InUseConflict> | undefined;
  if (!data || typeof data.total !== 'number' || !Array.isArray(data.usedBy)) return null;
  return { message: data.message ?? e.message, total: data.total, usedBy: data.usedBy };
}

/** Rótulo de cada medida de perforación, por tipo de herraje y en el orden del diálogo. */
export const DRILLING_LABELS: {
  hinge: Record<keyof HingeDrilling, string>;
  slide: Record<keyof SlideDrilling, string>;
} = {
  hinge: {
    cupDiameterM: 'Diámetro de la cazoleta',
    cupDepthM: 'Profundidad de la cazoleta',
    cupEdgeDistanceM: 'Del canto de la puerta al centro de la cazoleta',
    endOffsetM: 'De los extremos de la puerta a las cazoletas',
    plateSetbackM: 'Del canto delantero a los agujeros de la placa',
    plateHoleSpacingM: 'Entre los agujeros de la placa',
    plateHoleDiameterM: 'Diámetro de los agujeros de la placa',
    plateHoleDepthM: 'Profundidad de los agujeros de la placa',
  },
  slide: {
    axisHeightM: 'Del borde inferior de la caja al eje',
    holesFromFrontM: 'Agujeros desde el canto delantero',
    holeDiameterM: 'Diámetro de los agujeros',
    holeDepthM: 'Profundidad de los agujeros',
  },
};

/** Traducción de un 400 de la API sobre `drilling`; null si el mensaje es de otra cosa. */
function drillingErrorText(message: string): string | null {
  if (/Only a hinge or a slide can have drilling/.test(message)) {
    return 'solo las bisagras y las correderas llevan medidas de perforación';
  }
  if (/A (hinge|slide) drilling cannot have/.test(message)) {
    return 'hay medidas de perforación que no son de este tipo de herraje';
  }
  if (/holesFromFrontM must be increasing and shorter than the slide length/.test(message)) {
    return 'los agujeros tienen que ser crecientes y menores que el largo de la corredera';
  }
  if (!/drilling\./.test(message)) return null;
  const labels: Record<string, string> = { ...DRILLING_LABELS.hinge, ...DRILLING_LABELS.slide };
  const key = Object.keys(labels).find((k) => message.includes(k));
  return key ? `valor no válido o fuera de límites: ${labels[key]}` : 'medidas de perforación no válidas';
}

/** Motivo, en español, de un alta o edición del catálogo que rechazó la API. */
export function catalogErrorText(e: unknown): string {
  if (!(e instanceof ApiError)) return 'error del servidor';
  if (e.isNetworkError) return 'sin conexión con el servidor';
  if (e.status === 409 && /with code .* already exists/.test(e.message)) {
    return 'ya existe un ítem con ese código';
  }
  if (e.status === 404 && /Offcut with id .* not found/.test(e.message)) {
    return 'el retazo ya no existe: recargá la página';
  }
  if (e.status === 400) {
    if (/is (too-small|too-long|too-wide) for its board/.test(e.message)) {
      return 'las medidas del retazo no entran en la placa del tablero';
    }
    const drilling = drillingErrorText(e.message);
    if (drilling) return drilling;
    if (/email must be an email/.test(e.message)) return 'el mail no es válido';
    const data = e.data as { message?: unknown } | undefined;
    return data?.message ? e.message : 'datos no válidos';
  }
  return 'error del servidor';
}

export type FieldParse<T> = { ok: true; value: T } | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export const formatNumber = (n: number): string =>
  n.toLocaleString('es-AR', { maximumFractionDigits: 4 });

/** Número es-AR: coma decimal y punto de miles (en grupos de tres). null si no lo es. */
export function parseEsAr(text: string): number | null {
  const clean = text.trim();
  if (/^\d+(,\d+)?$/.test(clean)) return Number(clean.replace(',', '.'));
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(clean)) {
    return Number(clean.replace(/\./g, '').replace(',', '.'));
  }
  return null;
}

const priceFormat = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Texto de un precio para su celda (es-AR, 2 decimales, sin el signo $). */
export function formatPriceText(price: number): string {
  return priceFormat.format(price);
}

/** Precio en ARS con hasta 2 decimales; el de un tablero (`positive`) tiene que ser mayor que 0. */
export function parsePrice(text: string, options?: { positive?: boolean }): FieldParse<number> {
  const clean = text.replace('$', '').trim();
  const value = parseEsAr(clean);
  if (value === null) return fail('Ingresá un precio, p. ej. 24.000,50.');
  if ((clean.split(',')[1]?.length ?? 0) > 2) return fail('Hasta 2 decimales.');
  if (options?.positive && value <= 0) return fail('El precio tiene que ser mayor que 0.');
  const { min, max } = CATALOG_LIMITS.price;
  if (value < min || value > max) {
    return fail(`Debe estar entre ${formatNumber(min)} y ${formatNumber(max)}.`);
  }
  return { ok: true, value };
}

/** Medida escrita en mm (admite también punto decimal: «0.4»), devuelta en metros. */
export function parseMm(text: string, limitsM: { min: number; max: number }): FieldParse<number> {
  const clean = text.trim();
  const value = parseEsAr(clean) ?? (/^\d+\.\d+$/.test(clean) ? Number(clean) : null);
  const min = mToMm(limitsM.min);
  const max = mToMm(limitsM.max);
  const range = `Debe estar entre ${formatNumber(min)} y ${formatNumber(max)} mm.`;
  if (value === null) return fail(`Ingresá un número en milímetros. ${range}`);
  if (value < min || value > max) return fail(range);
  return { ok: true, value: mmToM(value) };
}

/** Porcentaje de un ajuste masivo (con signo, hasta 3 decimales). */
export function parsePercent(text: string): FieldParse<number> {
  const clean = text.replace('%', '').trim().replace(',', '.');
  const { min, max } = CATALOG_LIMITS.adjustmentPercent;
  if (!/^[+-]?\d+(\.\d{1,3})?$/.test(clean)) return fail('Ingresá un porcentaje, p. ej. 12,5.');
  const value = Number(clean);
  if (value < min || value > max) {
    return fail(`Debe estar entre ${formatNumber(min)} y ${formatNumber(max)} %.`);
  }
  return { ok: true, value };
}

function parseText(text: string, max: number): FieldParse<string> {
  const value = text.trim();
  if (value === '') return fail('Es obligatorio.');
  if (value.length > max) return fail(`Hasta ${max} caracteres.`);
  return { ok: true, value };
}

/** Nombre obligatorio de un ítem. */
export function parseName(text: string): FieldParse<string> {
  return parseText(text, CATALOG_LIMITS.name.max);
}

/** Código opcional: vacío es null (sin código). */
export function parseCode(text: string): FieldParse<string | null> {
  if (text.trim() === '') return { ok: true, value: null };
  return parseText(text, CATALOG_LIMITS.code.max);
}

/** Familia de una corredera. */
export function parseFamily(text: string): FieldParse<string> {
  return parseText(text, 100);
}

/** Texto opcional de hasta `max` caracteres: vacío es null. */
export function parseOptionalText(text: string, max: number): FieldParse<string | null> {
  if (text.trim() === '') return { ok: true, value: null };
  return parseText(text, max);
}

/** Valor de la lista «Proveedor»: vacío («Sin proveedor») es null. */
export function parseSupplierId(text: string): FieldParse<string | null> {
  return { ok: true, value: text === '' ? null : text };
}

/** Código del artículo en el proveedor. */
export function parseSupplierCode(text: string): FieldParse<string | null> {
  return parseOptionalText(text, CATALOG_LIMITS.supplierCode.max);
}

/** Nombre obligatorio de un proveedor. */
export function parseSupplierName(text: string): FieldParse<string> {
  return parseText(text, CATALOG_LIMITS.supplier.name.max);
}

export function parsePhone(text: string): FieldParse<string | null> {
  return parseOptionalText(text, CATALOG_LIMITS.supplier.phone.max);
}

export function parseNotes(text: string): FieldParse<string | null> {
  return parseOptionalText(text, CATALOG_LIMITS.supplier.notes.max);
}

export function parseEmail(text: string): FieldParse<string | null> {
  const parsed = parseOptionalText(text, CATALOG_LIMITS.supplier.email.max);
  if (!parsed.ok || parsed.value === null) return parsed;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsed.value)) {
    return fail('Ingresá un mail, p. ej. ventas@maderas.com.');
  }
  return parsed;
}

/** Metros por rollo de tapacanto; vacío es null (se compra por metro). */
export function parseRollLength(text: string): FieldParse<number | null> {
  const clean = text.trim();
  if (clean === '') return { ok: true, value: null };
  const value = parseEsAr(clean);
  const { min, max } = CATALOG_LIMITS.rollLengthM;
  if (value === null || value < min || value > max) {
    return fail(`Debe estar entre ${formatNumber(min)} y ${formatNumber(max)} m.`);
  }
  return { ok: true, value };
}

/** Unidades o pares por caja (entero); vacío es null (suelto). */
export function parsePackQty(text: string): FieldParse<number | null> {
  const clean = text.trim();
  if (clean === '') return { ok: true, value: null };
  const value = parseEsAr(clean);
  const { min, max } = CATALOG_LIMITS.packQty;
  if (value === null || !Number.isInteger(value) || value < min || value > max) {
    return fail(`Debe ser un entero entre ${formatNumber(min)} y ${formatNumber(max)}.`);
  }
  return { ok: true, value };
}

/** Texto de una cantidad (metros por rollo, unidades por caja) para su celda. */
export function formatQtyText(qty: number | null): string {
  return qty === null ? '' : formatNumber(qty);
}

/** Opciones de la lista «Proveedor» de las tablas del catálogo. */
export function supplierOptions(suppliers: Supplier[]): { value: string; label: string }[] {
  return [
    { value: '', label: 'Sin proveedor' },
    ...suppliers.map((s) => ({ value: s.id, label: s.name })),
  ];
}

/** Cuántos ítems de los tres catálogos tienen ese proveedor. */
export function supplierItemCount(
  supplierId: string,
  catalogs: Record<'materials' | 'edgeBandings' | 'hardware', { supplierId: string | null }[]>,
): number {
  const { materials, edgeBandings, hardware } = catalogs;
  return [...materials, ...edgeBandings, ...hardware].filter((i) => i.supplierId === supplierId)
    .length;
}

/** Confirmación de borrado de un proveedor, con los ítems que quedan sin él. */
export function supplierDeleteText(name: string, items: number): string {
  const effect =
    items === 0
      ? 'Ningún ítem lo tiene asignado.'
      : items === 1
        ? '1 ítem queda sin proveedor.'
        : `${items} ítems quedan sin proveedor.`;
  return `¿Borrar «${name}»? ${effect}`;
}

/** Campos escritos en la fila nueva de un proveedor. */
export type SupplierDraft = {
  name: string;
  phone: string;
  email: string;
  notes: string;
};

/** Campos de proveedor comunes a las filas nuevas de los tres catálogos. */
type ArticleDraft = {
  /** '' = sin proveedor. */
  supplierId: string;
  supplierCode: string;
};

/** Campos escritos en la fila nueva de un tablero (medidas en mm). */
export type MaterialDraft = {
  name: string;
  code: string;
  color: string;
  thicknessMm: string;
  boardLengthMm: string;
  boardWidthMm: string;
  hasGrain: boolean;
  /** Precio por m². */
  price: string;
} & ArticleDraft;

export type EdgeBandingDraft = {
  name: string;
  code: string;
  color: string;
  thicknessMm: string;
  heightMm: string;
  discount: boolean;
  pricePerMeter: string;
  rollLengthM: string;
} & ArticleDraft;

export type HardwareDraft = {
  name: string;
  code: string;
  kind: HardwareKind;
  unit: HardwareUnit;
  price: string;
  /** Los tres siguientes, solo en correderas. */
  family: string;
  lengthMm: string;
  sideClearanceMm: string;
  /** Unidades o pares por caja. */
  packQty: string;
} & ArticleDraft;

export type DraftResult<D, I> =
  | { ok: true; input: I }
  | { ok: false; errors: Partial<Record<keyof D, string>> };

/** Lee un campo y, si no vale, anota su error. */
function reader<D>(errors: Partial<Record<keyof D, string>>) {
  return <T>(key: keyof D, parsed: FieldParse<T>): T | undefined => {
    if (parsed.ok) return parsed.value;
    errors[key] = parsed.error;
    return undefined;
  };
}

function draftResult<D, I>(
  errors: Partial<Record<keyof D, string>>,
  build: () => I,
): DraftResult<D, I> {
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, input: build() };
}

/** Alta de un proveedor. Obligatorio: nombre. */
export function supplierPayload(draft: SupplierDraft): DraftResult<SupplierDraft, SupplierInput> {
  const errors: Partial<Record<keyof SupplierDraft, string>> = {};
  const read = reader<SupplierDraft>(errors);

  const name = read('name', parseSupplierName(draft.name));
  const phone = read('phone', parsePhone(draft.phone));
  const email = read('email', parseEmail(draft.email));
  const notes = read('notes', parseNotes(draft.notes));

  return draftResult(errors, () => ({
    name: name!,
    phone: phone!,
    email: email!,
    notes: notes!,
  }));
}

/** Alta de un tablero. Obligatorios: nombre y precio; las medidas vacías usan las de la API. */
export function materialPayload(draft: MaterialDraft): DraftResult<MaterialDraft, MaterialInput> {
  const errors: Partial<Record<keyof MaterialDraft, string>> = {};
  const read = reader<MaterialDraft>(errors);
  const optionalMm = (
    key: 'thicknessMm' | 'boardLengthMm' | 'boardWidthMm',
    limits: { min: number; max: number },
  ) => (draft[key].trim() === '' ? undefined : read(key, parseMm(draft[key], limits)));

  const name = read('name', parseName(draft.name));
  const price = read('price', parsePrice(draft.price, { positive: true }));
  const code = read('code', parseCode(draft.code));
  const thickness = optionalMm('thicknessMm', CATALOG_LIMITS.boardThicknessM);
  const boardWidth = optionalMm('boardLengthMm', CATALOG_LIMITS.boardSideM);
  const boardHeight = optionalMm('boardWidthMm', CATALOG_LIMITS.boardSideM);
  const supplierCode = read('supplierCode', parseSupplierCode(draft.supplierCode));

  return draftResult(errors, () => ({
    name: name!,
    price: price!,
    code: code ?? undefined,
    color: draft.color || undefined,
    thickness,
    boardWidth,
    boardHeight,
    hasGrain: draft.hasGrain,
    supplierId: draft.supplierId || null,
    supplierCode: supplierCode!,
  }));
}

/** Alta de un tapacanto. Obligatorios: nombre, espesor y precio. */
export function edgeBandingPayload(
  draft: EdgeBandingDraft,
): DraftResult<EdgeBandingDraft, EdgeBandingInput> {
  const errors: Partial<Record<keyof EdgeBandingDraft, string>> = {};
  const read = reader<EdgeBandingDraft>(errors);

  const name = read('name', parseName(draft.name));
  const code = read('code', parseCode(draft.code));
  const thickness = read(
    'thicknessMm',
    parseMm(draft.thicknessMm, CATALOG_LIMITS.edgeThicknessM),
  );
  const height =
    draft.heightMm.trim() === ''
      ? undefined
      : read('heightMm', parseMm(draft.heightMm, CATALOG_LIMITS.edgeHeightM));
  const pricePerMeter = read('pricePerMeter', parsePrice(draft.pricePerMeter));
  const rollLengthM = read('rollLengthM', parseRollLength(draft.rollLengthM));
  const supplierCode = read('supplierCode', parseSupplierCode(draft.supplierCode));

  return draftResult(errors, () => ({
    name: name!,
    thickness: thickness!,
    pricePerMeter: pricePerMeter!,
    code: code ?? undefined,
    color: draft.color || undefined,
    height,
    discount: draft.discount,
    rollLengthM: rollLengthM!,
    supplierId: draft.supplierId || null,
    supplierCode: supplierCode!,
  }));
}

/** Alta de un herraje. Las correderas exigen además familia, largo y holgura. */
export function hardwarePayload(draft: HardwareDraft): DraftResult<HardwareDraft, HardwareInput> {
  const errors: Partial<Record<keyof HardwareDraft, string>> = {};
  const read = reader<HardwareDraft>(errors);

  const name = read('name', parseName(draft.name));
  const code = read('code', parseCode(draft.code));
  const price = read('price', parsePrice(draft.price));
  const packQty = read('packQty', parsePackQty(draft.packQty));
  const supplierCode = read('supplierCode', parseSupplierCode(draft.supplierCode));
  const slide =
    draft.kind === 'slide'
      ? {
          family: read('family', parseFamily(draft.family)),
          lengthM: read('lengthMm', parseMm(draft.lengthMm, CATALOG_LIMITS.slideLengthM)),
          sideClearanceM: read(
            'sideClearanceMm',
            parseMm(draft.sideClearanceMm, CATALOG_LIMITS.sideClearanceM),
          ),
        }
      : {};

  return draftResult(errors, () => ({
    name: name!,
    kind: draft.kind,
    unit: draft.unit,
    price: price!,
    code: code ?? undefined,
    ...slide,
    packQty: packQty!,
    supplierId: draft.supplierId || null,
    supplierCode: supplierCode!,
  }));
}

export type HardwareGroup = { key: string; label: string; items: Hardware[] };

/** Herrajes para la tabla: bisagras, correderas (una por familia, por largo) y manijas. */
export function groupHardware(hardware: Hardware[]): HardwareGroup[] {
  const ofKind = (kind: HardwareKind) => hardware.filter((h) => h.kind === kind);
  const slides = ofKind('slide');
  const families = [...new Set(slides.map((h) => h.family ?? ''))].sort((a, b) =>
    a.localeCompare(b, 'es'),
  );
  const groups: HardwareGroup[] = [
    { key: 'hinge', label: 'Bisagras', items: ofKind('hinge') },
    ...families.map((family) => ({
      key: `slide:${family}`,
      label: `Correderas · ${family}`,
      items: slides
        .filter((h) => (h.family ?? '') === family)
        .sort((a, b) => (a.lengthM ?? 0) - (b.lengthM ?? 0)),
    })),
    { key: 'handle', label: 'Manijas', items: ofKind('handle') },
  ];
  return groups.filter((g) => g.items.length > 0);
}

export function priceChangeKey(entity: CatalogEntity, entityId: string): string {
  return `${entity}:${entityId}`;
}

/** Último cambio por ítem ({@link priceChangeKey}). */
export function latestChangeMap(changes: PriceChange[]): Map<string, PriceChange> {
  return new Map(changes.map((c) => [priceChangeKey(c.entity, c.entityId), c]));
}
