import {
  buildClientQuoteDocument,
  buildClientQuotePreview,
  computeClientQuote,
  estimateLaborMinutes,
  furnitureLaborMinutes,
  furnitureQuoteDetail,
  laborCost,
  resolveQuoteSettings,
  QUOTE_LIMITS,
  type BusinessDefaults,
} from './clientQuote';
import { furnitureDrawings, type QuoteDrawingsSetting } from './furnitureDrawing';
import { calculateFurnitureCost, roundMoney } from './cost';
import { normalizeFurnitureModule } from './structure';
import type { FrontZone, FurnitureCatalog, FurnitureModule, HardwareRef } from './types';

const BOARDS = [
  { id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 24_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
];
const hw = (over: Partial<HardwareRef> & Pick<HardwareRef, 'id' | 'kind' | 'price'>): HardwareRef => ({
  name: over.id,
  unit: 'unit',
  lengthM: null,
  family: null,
  sideClearanceM: null,
  ...over,
});
const CATALOG: FurnitureCatalog = {
  boards: BOARDS,
  edges: [{ id: 'pvc-2', name: 'PVC 2 mm', thickness: 0.002, discount: true, pricePerMeter: 1_000 }],
  hardware: [
    hw({ id: 'bisagra', kind: 'hinge', price: 850 }),
    hw({ id: 'manija', kind: 'handle', price: 1_200 }),
    hw({ id: 'corr-50', kind: 'slide', price: 5_000, unit: 'pair', lengthM: 0.5, family: 'tele', sideClearanceM: 0.0125 }),
  ],
};
const RATES = { minutesPerPiece: 6, minutesPerEdgeMeter: 1.5, minutesPerHardware: 5 };
const puerta = (id: string, hinge: 'left' | 'right'): FrontZone => ({
  id,
  height: 0.8,
  kind: 'door',
  hinge,
});

function bajo(): FurnitureModule {
  return normalizeFurnitureModule(
    {
      id: 'm1',
      type: 'base_cabinet',
      width: 0.6,
      height: 0.8,
      depth: 0.5,
      thickness: 0.018,
      compartments: [
        { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.8 }] },
        { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.8 }] },
      ],
      hasBackPanel: true,
      posX: 0,
      posZ: 0,
      frameColor: '#8b7355',
      materialConfig: {
        defaultMaterialId: 'mat-a',
        overrides: { panels: {}, shelves: {}, compartments: {} },
      },
      edgeConfig: { defaultEdgeBandingId: 'pvc-2', overrides: {} },
      fronts: { c1: [puerta('a', 'left')], c2: [puerta('b', 'right')] },
    },
    CATALOG,
  );
}

function cajonera(): FurnitureModule {
  return normalizeFurnitureModule(
    {
      id: 'cajonera',
      type: 'drawer_unit',
      width: 0.5,
      height: 0.72,
      depth: 0.56,
      thickness: 0.018,
      compartments: [{ id: 'c1', width: 0.5, sections: [{ id: 's1', height: 0.72 }] }],
      hasBackPanel: true,
      posX: 0,
      posZ: 0,
      frameColor: '#8b7355',
      fronts: { c1: [0, 1, 2].map((i) => ({ id: `z${i}`, height: 0.24, kind: 'drawer' as const })) },
    },
    CATALOG,
  );
}

const TALLER: BusinessDefaults = {
  laborRatePerHour: 12_000,
  minutesPerPiece: 6,
  minutesPerEdgeMeter: 1.5,
  minutesPerHardware: 5,
  marginPct: 0.35,
  vatRate: 0.21,
  validityDays: 15,
  paymentTerms: '50 % al confirmar',
  deliveryTerms: '30 días',
  drawings: 'both',
};

describe('estimateLaborMinutes', () => {
  it('mueble bajo: 8 piezas, 8,258 m de canto, 6 herrajes y 90,387 min', () => {
    const est = estimateLaborMinutes(bajo(), CATALOG, RATES);
    expect(est.pieces).toBe(8);
    expect(est.edgeMeters).toBeCloseTo(8.258, 9);
    expect(est.hardwareUnits).toBe(6);
    expect(est.minutes).toBeCloseTo(90.387, 9);
    expect(roundMoney(laborCost(est.minutes, 12_000))).toBe(18_077.4);
  });

  it('cajonera: cuenta las cajas y cada par de correderas como una unidad', () => {
    const est = estimateLaborMinutes(cajonera(), CATALOG, RATES);
    expect(est.pieces).toBe(23);
    expect(est.hardwareUnits).toBe(6);
  });
});

describe('furnitureLaborMinutes', () => {
  it('usa el override si no es null y la estimación si lo es', () => {
    const est = estimateLaborMinutes(bajo(), CATALOG, RATES);
    expect(furnitureLaborMinutes(est, 120)).toBe(120);
    expect(laborCost(120, 12_000)).toBe(24_000);
    expect(furnitureLaborMinutes(est, null)).toBe(est.minutes);
    expect(furnitureLaborMinutes(est, undefined)).toBe(est.minutes);
    expect(furnitureLaborMinutes(est, 0)).toBe(0);
  });
});

describe('resolveQuoteSettings', () => {
  it('ausente o null usa el taller; 0 es 0; el descuento por defecto es 0', () => {
    const r = resolveQuoteSettings({ marginPct: null, vatRate: 0, notes: 'Hola' }, TALLER);
    expect(r.marginPct).toBe(0.35);
    expect(r.vatRate).toBe(0);
    expect(r.discountPct).toBe(0);
    expect(r.laborRatePerHour).toBe(12_000);
    expect(r.validityDays).toBe(15);
    expect(r.paymentTerms).toBe('50 % al confirmar');
    expect(r.notes).toBe('Hola');
    expect(r.extras).toEqual([]);
    expect(resolveQuoteSettings({}, TALLER).notes).toBeNull();
  });

  it('drawings: ausente o null usa el del taller; un valor explícito gana', () => {
    const taller: BusinessDefaults = { ...TALLER, drawings: 'elevation' };
    expect(resolveQuoteSettings({}, taller).drawings).toBe('elevation');
    expect(resolveQuoteSettings(null, taller).drawings).toBe('elevation');
    expect(resolveQuoteSettings({ drawings: null }, taller).drawings).toBe('elevation');
    expect(resolveQuoteSettings({ drawings: 'none' }, taller).drawings).toBe('none');
    expect(resolveQuoteSettings({ drawings: 'both' }, taller).drawings).toBe('both');
  });

  it('los límites existen', () => {
    expect(QUOTE_LIMITS.marginPct.max).toBe(5);
    expect(QUOTE_LIMITS.extras.max).toBe(30);
  });
});

describe('computeClientQuote', () => {
  const settings = (over = {}) =>
    resolveQuoteSettings(
      { marginPct: 0.4, discountPct: 0.05, vatRate: 0.21, laborRatePerHour: 10_000, ...over },
      TALLER,
    );

  it('ejemplo completo: 168.000 → total 210.358,50', () => {
    const q = computeClientQuote({
      furniture: [
        { id: 'f1', description: 'Mueble', detail: 'x', materialsCost: 100_000, laborMinutes: 120 },
      ],
      settings: settings({
        extras: [{ id: 'e1', description: 'Colocación', amount: 15_000 }],
      }),
    });
    expect(q.lines[0].amount).toBe(168_000);
    expect(q.subtotal).toBe(183_000);
    expect(q.discount).toBe(9_150);
    expect(q.net).toBe(173_850);
    expect(q.vat).toBe(36_508.5);
    expect(q.total).toBe(210_358.5);
    expect(q.extras).toHaveLength(1);
    expect(q.internal.materialsCost).toBe(100_000);
    expect(q.internal.laborCost).toBe(20_000);
    expect(q.internal.laborMinutes).toBe(120);
    expect(q.internal.profit).toBeCloseTo(48_000, 6);
    expect(q.internal.marginOnPricePct).toBeCloseTo((48_000 / 168_000) * 100, 6);
  });

  it('redondea por línea: tres de 1.000,01 al 35 % suman 4.050,03', () => {
    const q = computeClientQuote({
      furniture: [1, 2, 3].map((i) => ({
        id: `f${i}`,
        description: `M${i}`,
        detail: '',
        materialsCost: 1_000.01,
        laborMinutes: 0,
      })),
      settings: resolveQuoteSettings({ marginPct: 0.35, discountPct: 0, vatRate: 0 }, TALLER),
    });
    expect(q.lines.map((l) => l.amount)).toEqual([1_350.01, 1_350.01, 1_350.01]);
    expect(q.subtotal).toBe(4_050.03);
  });

  it('sin marginPct usa el 35 % del taller; con vatRate 0 el total es el neto', () => {
    const q = computeClientQuote({
      furniture: [
        { id: 'f1', description: 'M', detail: '', materialsCost: 1_000, laborMinutes: 0 },
      ],
      settings: resolveQuoteSettings({ vatRate: 0 }, TALLER),
    });
    expect(q.lines[0].amount).toBe(1_350);
    expect(q.vat).toBe(0);
    expect(q.total).toBe(q.net);
    expect(q.discount).toBe(0);
  });

  it('sin líneas el margen sobre el precio es 0', () => {
    const q = computeClientQuote({ furniture: [], settings: resolveQuoteSettings({}, TALLER) });
    expect(q.internal.marginOnPricePct).toBe(0);
    expect(q.total).toBe(0);
  });
});

describe('buildClientQuotePreview', () => {
  const build = (overrides: Record<string, number | null> = {}) =>
    buildClientQuotePreview({
      modules: [bajo(), cajonera()],
      catalog: CATALOG,
      business: { name: 'Taller', taxId: null, phone: null, email: null, address: null, logoDataUrl: null },
      defaults: TALLER,
      settings: { discountPct: 0.05, extras: [{ id: 'e1', description: 'Flete', amount: 1_000 }] },
      client: { name: 'Ana', phone: null, email: null, address: null },
      projectName: 'Cocina',
      overrides,
      baseDate: new Date('2026-12-20T12:00:00.000Z'),
    });

  it('un override de 120 min cambia la línea y la mano de obra; null vuelve a la estimación', () => {
    const base = build();
    const over = build({ m1: 120 });
    const est = estimateLaborMinutes(bajo(), CATALOG, RATES);
    const mat = calculateFurnitureCost(bajo(), CATALOG).total;
    expect(base.labor[0].override).toBeNull();
    expect(base.labor[0].minutes).toBeCloseTo(est.minutes, 9);
    expect(over.labor[0].override).toBe(120);
    expect(over.document.lines[0].amount).toBe(roundMoney((mat + 24_000) * 1.35).toFixed(2));
    expect(over.document.lines[0].amount).not.toBe(base.document.lines[0].amount);
    expect(over.internal.laborMinutes).toBeCloseTo(120 + base.labor[1].minutes, 9);
    expect(build({ m1: null }).document.total).toBe(base.document.total);
  });

  it('labor trae pieces, edgeMeters, hardwareUnits, minutes y override por mueble', () => {
    const { labor } = build();
    expect(labor).toHaveLength(2);
    expect(labor[0]).toEqual(
      expect.objectContaining({ furnitureId: 'm1', pieces: 8, hardwareUnits: 6, override: null }),
    );
    expect(labor[0].edgeMeters).toBeCloseTo(8.258, 9);
    expect(labor[1].pieces).toBe(23);
    expect(typeof labor[0].description).toBe('string');
  });

  it('los importes son strings con dos decimales y la fecha va en la validez', () => {
    const { document, internal } = build();
    expect(document.number).toBeNull();
    expect(document.total).toMatch(/^\d+\.\d{2}$/);
    expect(document.extras[0].amount).toBe('1000.00');
    expect(document.validUntil).toBe('2027-01-04T12:00:00.000Z');
    expect(internal.materialsCost).toMatch(/^\d+\.\d{2}$/);
    expect(internal.profit).toMatch(/^-?\d+\.\d{2}$/);
  });
});

describe('buildClientQuotePreview: dibujos en las líneas', () => {
  const preview = (taller: QuoteDrawingsSetting, project?: QuoteDrawingsSetting | null) =>
    buildClientQuotePreview({
      modules: [bajo(), cajonera()],
      catalog: CATALOG,
      business: { name: 'Taller', taxId: null, phone: null, email: null, address: null, logoDataUrl: null },
      defaults: { ...TALLER, drawings: taller },
      settings: { drawings: project },
      client: { name: null, phone: null, email: null, address: null },
      projectName: 'Cocina',
      overrides: {},
      baseDate: new Date('2026-12-20T12:00:00.000Z'),
    }).document.lines;

  it("con 'both' cada línea lleva la vista de frente y la isométrica de su mueble", () => {
    const lines = preview('both');
    expect(lines).toHaveLength(2);
    expect(lines[0].drawings).toEqual(furnitureDrawings(bajo(), CATALOG, 'both'));
    expect(lines[1].drawings).toEqual(furnitureDrawings(cajonera(), CATALOG, 'both'));
    expect(lines[0].drawings?.isometric).toContain('<svg');
  });

  it("con 'elevation' solo va la vista de frente", () => {
    const [line] = preview('both', 'elevation');
    expect(line.drawings?.elevation).toContain('<svg');
    expect(line.drawings).not.toHaveProperty('isometric');
  });

  it("con 'none' la línea no tiene la clave drawings", () => {
    for (const line of preview('both', 'none')) expect(line).not.toHaveProperty('drawings');
  });

  it('un null en el proyecto usa el ajuste del taller', () => {
    expect(preview('none', null)[0]).not.toHaveProperty('drawings');
    expect(preview('elevation', null)[0].drawings).toEqual(
      furnitureDrawings(bajo(), CATALOG, 'elevation'),
    );
  });
});

describe('detalle y documento', () => {
  it('detalle con medidas en cm, material y frentes', () => {
    expect(furnitureQuoteDetail(bajo(), CATALOG)).toBe('60 × 80 × 50 cm · Melamina blanca · 2 puertas');
    expect(furnitureQuoteDetail(cajonera(), CATALOG)).toContain('3 cajones');
  });

  it('el costo de materiales del mueble alimenta la línea', () => {
    const mod = bajo();
    const mat = calculateFurnitureCost(mod, CATALOG).total;
    const est = estimateLaborMinutes(mod, CATALOG, RATES);
    const q = computeClientQuote({
      furniture: [
        { id: mod.id, description: 'Bajo', detail: '', materialsCost: mat, laborMinutes: est.minutes },
      ],
      settings: resolveQuoteSettings({}, TALLER),
    });
    const labor = laborCost(est.minutes, 12_000);
    expect(q.lines[0].amount).toBe(roundMoney((mat + labor) * 1.35));
  });

  it('arma el documento con la validez desde la fecha de emisión', () => {
    const settings = resolveQuoteSettings({ discountPct: 0.1 }, TALLER);
    const totals = computeClientQuote({
      furniture: [{ id: 'f', description: 'M', detail: 'd', materialsCost: 1_000, laborMinutes: 0 }],
      settings,
    });
    const doc = buildClientQuoteDocument({
      number: null,
      issuedAt: null,
      baseDate: new Date('2026-12-20T12:00:00.000Z'),
      business: { name: 'Taller', taxId: null, phone: null, email: null, address: null, logoDataUrl: null },
      client: { name: 'Ana', phone: null, email: null, address: null },
      projectName: 'Cocina',
      totals,
      settings,
    });
    expect(doc.number).toBeNull();
    expect(doc.issuedAt).toBeNull();
    expect(doc.validUntil).toBe('2027-01-04T12:00:00.000Z');
    expect(doc.total).toBe(totals.total);
    expect(doc.discountPct).toBe(0.1);
    expect(doc.vatRate).toBe(0.21);
    expect(doc.conditions.paymentTerms).toBe('50 % al confirmar');
    expect(doc.projectName).toBe('Cocina');
    expect(doc.lines).toHaveLength(1);
  });
});
