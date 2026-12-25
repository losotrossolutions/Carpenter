import { EdgeBanding, Hardware, Prisma } from '@prisma/client';
import { calculateFurnitureCost } from '@core/cost';
import {
  buildClientQuoteDocument as buildEngineDocument,
  computeClientQuote,
  estimateLaborMinutes,
  furnitureQuoteDetail,
  resolveQuoteSettings,
  type BusinessDefaults,
  type ResolvedQuoteSettings,
} from '@core/clientQuote';
import { normalizeFurnitureModule } from '@core/structure';
import type { FurnitureCatalog, FurnitureModule } from '@core/types';
import {
  edgeBandingsToCatalog,
  hardwareToCatalog,
} from '../../furniture/domain/furniture-core.mapper';
import {
  buildClientQuoteDocument,
  computeClientQuoteDecimal,
  laborMinutesDecimal,
} from './client-quote';
import { computeFurniturePricing } from './furniture-pricing';

const D = (v: string | number) => new Prisma.Decimal(v);

const settings = (over: Partial<ResolvedQuoteSettings> = {}): ResolvedQuoteSettings => ({
  marginPct: 0.4,
  discountPct: 0.05,
  vatRate: 0.21,
  laborRatePerHour: 10_000,
  validityDays: 15,
  paymentTerms: null,
  deliveryTerms: null,
  notes: null,
  extras: [],
  drawings: 'both',
  ...over,
});

describe('computeClientQuoteDecimal', () => {
  it('R1: materiales, mano de obra, recargo, extra, descuento e IVA', () => {
    const t = computeClientQuoteDecimal({
      furniture: [
        { id: 'f1', description: 'Mueble', detail: '', materialsCost: D(100_000), laborMinutes: D(120) },
      ],
      settings: settings({ extras: [{ id: 'e1', description: 'Flete', amount: 15_000 }] }),
    });
    expect(t.lines[0].amount.toFixed(2)).toBe('168000.00');
    expect(t.subtotal.toFixed(2)).toBe('183000.00');
    expect(t.discount.toFixed(2)).toBe('9150.00');
    expect(t.net.toFixed(2)).toBe('173850.00');
    expect(t.vat.toFixed(2)).toBe('36508.50');
    expect(t.total.toFixed(2)).toBe('210358.50');
  });

  it('R4: tres muebles de 1.000,01 con 35 % dan tres líneas de 1.350,01', () => {
    const t = computeClientQuoteDecimal({
      furniture: ['a', 'b', 'c'].map((id) => ({
        id,
        description: id,
        detail: '',
        materialsCost: D('1000.01'),
        laborMinutes: D(0),
      })),
      settings: settings({ marginPct: 0.35, discountPct: 0, vatRate: 0 }),
    });
    expect(t.lines.map((l) => l.amount.toFixed(2))).toEqual(['1350.01', '1350.01', '1350.01']);
    expect(t.subtotal.toFixed(2)).toBe('4050.03');
  });

  it('R5: sin marginPct se usa el del taller; con vatRate 0 el total es el neto', () => {
    const defaults: BusinessDefaults = {
      laborRatePerHour: 10_000,
      marginPct: 0.35,
      vatRate: 0.21,
      validityDays: 15,
      paymentTerms: null,
      deliveryTerms: null,
      minutesPerPiece: 1,
      minutesPerEdgeMeter: 1,
      minutesPerHardware: 1,
      drawings: 'both',
    };
    const resolved = resolveQuoteSettings({ vatRate: 0 }, defaults);
    expect(resolved.marginPct).toBe(0.35);
    const t = computeClientQuoteDecimal({
      furniture: [
        { id: 'f1', description: 'M', detail: '', materialsCost: D(1000), laborMinutes: D(0) },
      ],
      settings: resolved,
    });
    expect(t.vat.toFixed(2)).toBe('0.00');
    expect(t.total.toFixed(2)).toBe(t.net.toFixed(2));
    expect(t.total.toFixed(2)).toBe('1350.00');
  });
});

const MAT_A = '33333333-3333-4333-8333-333333333333';
const MAT_HDF = '55555555-5555-4555-8555-555555555555';
const EDGE_2 = '66666666-6666-4666-8666-666666666666';
const HINGE_ID = '99999999-9999-4999-8999-999999999999';
const HANDLE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SLIDE_FAMILY = 'telescopica-45';

function hardwareRows(): Hardware[] {
  const row = (
    id: string,
    name: string,
    kind: string,
    price: string,
    unit: string,
    lengthM?: number,
  ) =>
    ({
      id,
      code: null,
      name,
      kind,
      price: D(price),
      unit,
      lengthM: lengthM ?? null,
      family: lengthM ? SLIDE_FAMILY : null,
      sideClearanceM: lengthM ? 0.0125 : null,
    }) as Hardware;
  return [
    row(HINGE_ID, 'Bisagra A', 'hinge', '812.37', 'unit'),
    row(HANDLE_ID, 'Manija barral', 'handle', '1499.99', 'unit'),
    row('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb00', 'Corredera 450', 'slide', '3005.05', 'pair', 0.45),
  ];
}

const edges = [
  {
    id: EDGE_2,
    name: 'PVC 2 mm',
    thickness: 0.002,
    discount: true,
    pricePerMeter: D('1250.50'),
  } as EdgeBanding,
];

const ms = [
  { id: MAT_A, name: 'Melamina', thickness: 0.018, price: D('24000.37') },
  { id: MAT_HDF, name: 'Fibrofácil', thickness: 0.003, price: D('7312.49') },
];

const hardware = hardwareRows();

const catalog: FurnitureCatalog = {
  boards: ms.map((m) => ({
    id: m.id,
    name: m.name,
    thickness: m.thickness,
    pricePerM2: Number(m.price),
    boardLengthM: 2.75,
    boardWidthM: 1.83,
    hasGrain: false,
  })),
  edges: edgeBandingsToCatalog(edges),
  hardware: hardwareToCatalog(hardware),
};

function mod(over: Partial<FurnitureModule>, id: string, name: string): FurnitureModule {
  return normalizeFurnitureModule(
    {
      id,
      name,
      type: 'base_cabinet',
      width: 0.6,
      height: 0.8,
      depth: 0.5,
      thickness: 0.018,
      hasBackPanel: true,
      posX: 0,
      posZ: 0,
      frameColor: '#8b7355',
      compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.764 }] }],
      materialConfig: {
        defaultMaterialId: MAT_A,
        overrides: { panels: {}, shelves: {}, compartments: {} },
      },
      edgeConfig: { defaultEdgeBandingId: EDGE_2, overrides: {} },
      hardwareConfig: { hingeId: HINGE_ID, slideFamily: SLIDE_FAMILY, handleId: HANDLE_ID },
      ...over,
    },
    catalog,
  );
}

describe('paridad del documento entre el motor y la versión Decimal', () => {
  it('el mueble bajo y la cajonera dan el mismo documento y total al centavo', () => {
    const modules = [
      mod({ fronts: { c1: [{ id: 'z1', height: 0.8, kind: 'door', hinge: 'double' }] } }, 'm1', 'Mueble bajo'),
      mod(
        {
          height: 0.9,
          fronts: {
            c1: [
              { id: 'z1', height: 0.3, kind: 'drawer' },
              { id: 'z2', height: 0.3, kind: 'drawer' },
              { id: 'z3', height: 0.3, kind: 'drawer' },
            ],
          },
        },
        'm2',
        'Cajonera',
      ),
    ];
    const rates = { minutesPerPiece: 7.5, minutesPerEdgeMeter: 2.25, minutesPerHardware: 3.5 };
    const st = settings({
      marginPct: 0.35,
      discountPct: 0.03,
      extras: [{ id: 'e1', description: 'Flete', amount: 12_345.67 }],
    });
    const business = {
      name: 'Taller',
      taxId: null,
      phone: null,
      email: null,
      address: null,
      logoDataUrl: null,
    };
    const client = { name: 'Ana', phone: null, email: null, address: null };
    const base = new Date('2026-12-22T10:00:00.000Z');

    const pricing = computeFurniturePricing(modules, ms, edges, hardware);
    const engineTotals = computeClientQuote({
      furniture: modules.map((m) => ({
        id: m.id,
        description: m.name ?? '',
        detail: furnitureQuoteDetail(m, catalog),
        materialsCost: calculateFurnitureCost(m, catalog).total,
        laborMinutes: estimateLaborMinutes(m, catalog, rates).minutes,
      })),
      settings: st,
    });
    const decimalTotals = computeClientQuoteDecimal({
      furniture: modules.map((m) => ({
        id: m.id,
        description: m.name ?? '',
        detail: furnitureQuoteDetail(m, catalog),
        materialsCost: pricing.byFurniture[m.id],
        laborMinutes: laborMinutesDecimal(estimateLaborMinutes(m, catalog, rates), rates),
      })),
      settings: st,
    });

    const args = {
      number: 7,
      issuedAt: base.toISOString(),
      baseDate: base,
      business,
      client,
      projectName: 'Proyecto',
      settings: st,
    };
    const engineDoc = buildEngineDocument({ ...args, totals: engineTotals });
    const doc = buildClientQuoteDocument({ ...args, totals: decimalTotals });

    expect(doc.lines.map((l) => l.amount)).toEqual(
      engineDoc.lines.map((l) => l.amount.toFixed(2)),
    );
    expect(doc.extras.map((e) => e.amount)).toEqual(['12345.67']);
    expect(doc.subtotal).toBe(engineDoc.subtotal.toFixed(2));
    expect(doc.discount).toBe(engineDoc.discount.toFixed(2));
    expect(doc.net).toBe(engineDoc.net.toFixed(2));
    expect(doc.vat).toBe(engineDoc.vat.toFixed(2));
    expect(doc.total).toBe(engineDoc.total.toFixed(2));
    expect(doc.discountPct).toBe(0.03);
    expect(doc.vatRate).toBe(0.21);
    expect(doc.validUntil).toBe(engineDoc.validUntil);
    expect(doc.number).toBe(7);
    expect(Number(doc.total)).toBeGreaterThan(0);
  });
});
