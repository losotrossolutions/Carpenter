import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildClientQuotePreview } from '@core/clientQuote';
import {
  furnitureToCoreModule,
  toFurnitureCatalog,
} from '../../furniture/domain/furniture-core.mapper';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { BusinessProfileService } from '../../business-profile/application/business-profile.service';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { IssuedQuoteRepository } from '../domain/issued-quote.repository';
import { ClientQuoteService } from './client-quote.service';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const MAT = '33333333-3333-4333-8333-333333333333';

function furnitureRow(laborMinutesOverride: number | null = null) {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    projectId: PROJECT_ID,
    type: 'base_cabinet',
    name: null,
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    compartments: [
      { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.764 }] },
      { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.764 }] },
    ],
    materialConfig: {
      defaultMaterialId: MAT,
      overrides: { panels: {}, shelves: {}, compartments: {} },
    },
    laborMinutesOverride,
  };
}

type SetupOptions = {
  projectExists?: boolean;
  rows?: Record<string, any>[];
  quoteSettings?: Record<string, unknown>;
  edgeBandings?: Record<string, any>[];
  hardware?: Record<string, any>[];
  /** Ajuste de dibujos del taller. */
  quoteDrawings?: string;
};

function setup(options: SetupOptions = {}) {
  const {
    projectExists = true,
    rows = [furnitureRow()],
    quoteSettings = {},
    edgeBandings = [],
    hardware = [],
    quoteDrawings = 'both',
  } = options;
  const issued: Record<string, unknown>[] = [];
  const orders: { issuedQuoteId: string; status: string }[] = [];
  const issuedQuoteRepository = {
    create: jest.fn().mockImplementation((data: Record<string, any>) => {
      const number = issued.length + 1;
      const row = {
        id: `00000000-0000-4000-8000-00000000000${number}`,
        number,
        projectId: data.projectId,
        issuedAt: data.issuedAt,
        validUntil: data.validUntil,
        total: data.total,
        document: { ...data.document, number, issuedAt: data.issuedAt.toISOString() },
        voidedAt: null,
      };
      issued.push(row);
      return Promise.resolve(row);
    }),
    findAllByProject: jest
      .fn()
      .mockImplementation(() =>
        Promise.resolve([...issued].sort((a: any, b: any) => b.number - a.number)),
      ),
    findById: jest
      .fn()
      .mockImplementation((id: string) =>
        Promise.resolve(issued.find((r: any) => r.id === id) ?? null),
      ),
    voidIfActive: jest.fn().mockImplementation((id: string) => {
      const row: any = issued.find((r: any) => r.id === id);
      if (!row || row.voidedAt) return Promise.resolve(null);
      if (orders.some((o) => o.issuedQuoteId === id && o.status !== 'cancelled')) {
        return Promise.resolve('blocked');
      }
      row.voidedAt = new Date();
      return Promise.resolve(row);
    }),
  };
  const furnitureRepository = {
    findAllByProject: jest.fn().mockResolvedValue(rows),
  };
  const state = { price: new Prisma.Decimal('24000') };
  const prisma = {
    project: {
      findUnique: jest.fn().mockImplementation(() =>
        Promise.resolve(
          projectExists
            ? {
                id: PROJECT_ID,
                name: 'Cocina',
                clientName: 'Ana',
                clientPhone: null,
                clientEmail: null,
                clientAddress: null,
                quoteSettings,
              }
            : null,
        ),
      ),
    },
    edgeBanding: { findMany: jest.fn().mockResolvedValue(edgeBandings) },
    hardware: { findMany: jest.fn().mockResolvedValue(hardware) },
    material: {
      findMany: jest.fn().mockImplementation(() =>
        Promise.resolve([
          {
            id: MAT,
            name: 'Melamina',
            thickness: 0.018,
            price: state.price,
            boardWidth: 2.75,
            boardHeight: 1.83,
            hasGrain: false,
            color: '#aa5500',
          },
        ]),
      ),
    },
  };
  const businessProfileService = {
    get: jest.fn().mockResolvedValue({
      id: 'default',
      name: 'Taller Sur',
      taxId: '20-1',
      phone: null,
      email: null,
      address: null,
      logoDataUrl: null,
      laborRatePerHour: new Prisma.Decimal('10000'),
      minutesPerPiece: 6,
      minutesPerEdgeMeter: 1.5,
      minutesPerHardware: 5,
      marginPct: new Prisma.Decimal('0.4'),
      vatRate: new Prisma.Decimal('0.21'),
      validityDays: 15,
      paymentTerms: 'Contado',
      deliveryTerms: null,
      quoteDrawings,
    }),
  };
  const service = new ClientQuoteService(
    issuedQuoteRepository as unknown as IssuedQuoteRepository,
    furnitureRepository as unknown as FurnitureRepository,
    businessProfileService as unknown as BusinessProfileService,
    prisma as unknown as PrismaService,
  );
  return { service, state, issued, orders, issuedQuoteRepository };
}

const EXTRA = { id: '44444444-4444-4444-8444-444444444444', description: 'Flete', amount: 1000 };

describe('ClientQuoteService.preview', () => {
  it('responde 404 si el proyecto no existe', async () => {
    const { service } = setup({ projectExists: false });
    await expect(service.preview(PROJECT_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('responde { document, internal, labor } con los valores del taller', async () => {
    const { service } = setup();
    const result = await service.preview(PROJECT_ID);
    expect(result.document.number).toBeNull();
    expect(result.document.issuedAt).toBeNull();
    expect(result.document.vatRate).toBe(0.21);
    expect(result.document.discountPct).toBe(0);
    expect(result.document.business.name).toBe('Taller Sur');
    expect(result.document.client.name).toBe('Ana');
    expect(result.document.conditions.paymentTerms).toBe('Contado');
    expect(result.document.lines).toHaveLength(1);
    expect(result.document.lines[0].amount).toMatch(/^\d+\.\d{2}$/);
    expect(result.internal.materialsCost).toMatch(/^\d+\.\d{2}$/);
    expect(typeof result.internal.laborMinutes).toBe('number');
    expect(result.labor).toHaveLength(1);
    expect(result.labor[0]).toEqual(
      expect.objectContaining({ pieces: 6, override: null, minutes: expect.any(Number) }),
    );
    expect(result.internal.laborMinutes).toBeCloseTo(result.labor[0].minutes, 6);
  });

  it('el override de minutos del mueble reemplaza la estimación', async () => {
    const { service } = setup({ rows: [furnitureRow(120)] });
    const result = await service.preview(PROJECT_ID);
    expect(result.internal.laborMinutes).toBe(120);
    expect(result.internal.laborCost).toBe('20000.00');
    expect(result.labor[0].override).toBe(120);
  });

  it('los ajustes del proyecto pisan los del taller y null deja el del taller', async () => {
    const { service } = setup({ quoteSettings: { vatRate: 0.1, marginPct: null, discountPct: 0.05 } });
    const result = await service.preview(PROJECT_ID);
    expect(result.document.vatRate).toBe(0.1);
    expect(result.document.discountPct).toBe(0.05);
    expect(result.document.discount).not.toBe('0.00');
  });
});

describe('ClientQuoteService.preview: dibujos en las líneas', () => {
  const lineFor = async (options: SetupOptions) =>
    (await setup(options).service.preview(PROJECT_ID)).document.lines[0];

  it("con 'both' lleva la vista de frente y la isométrica con el color del material", async () => {
    const line = await lineFor({});
    expect(line.drawings?.elevation).toContain('<svg');
    expect(line.drawings?.isometric).toContain('#aa5500');
  });

  it("con 'elevation' en el proyecto solo va la vista de frente", async () => {
    const line = await lineFor({ quoteSettings: { drawings: 'elevation' } });
    expect(line.drawings?.elevation).toContain('<svg');
    expect(line.drawings).not.toHaveProperty('isometric');
  });

  it("con 'none' la línea no tiene la clave drawings", async () => {
    expect(await lineFor({ quoteSettings: { drawings: 'none' } })).not.toHaveProperty('drawings');
  });

  it('un null en el proyecto usa el ajuste del taller', async () => {
    const line = await lineFor({ quoteDrawings: 'none', quoteSettings: { drawings: null } });
    expect(line).not.toHaveProperty('drawings');
  });

  it("un valor desconocido del taller se toma como 'both'", async () => {
    const line = await lineFor({ quoteDrawings: 'otro' });
    expect(line.drawings?.isometric).toContain('<svg');
  });
});

describe('paridad con buildClientQuotePreview', () => {
  const materials = [
    {
      id: MAT,
      name: 'Melamina',
      thickness: 0.018,
      price: new Prisma.Decimal('24000'),
      boardWidth: 2.75,
      boardHeight: 1.83,
      hasGrain: false,
      color: '#aa5500',
    },
  ];
  const edgeBandings = [
    {
      id: '55555555-5555-4555-8555-555555555555',
      name: 'PVC 2 mm',
      thickness: 0.002,
      discount: true,
      pricePerMeter: new Prisma.Decimal('1000'),
    },
  ];
  const hardware = [
    ['hinge', 'Bisagra', '850', 'unit', null, null, null],
    ['handle', 'Manija', '1200', 'unit', null, null, null],
    ['slide', 'Corredera 50', '5000', 'pair', 0.5, 'tele', 0.0125],
  ].map(([kind, name, price, unit, lengthM, family, sideClearanceM], i) => ({
    id: `66666666-6666-4666-8666-66666666666${i}`,
    kind,
    name,
    price: new Prisma.Decimal(price as string),
    unit,
    lengthM,
    family,
    sideClearanceM,
  }));
  const bajo = {
    ...furnitureRow(),
    edgeConfig: { defaultEdgeBandingId: edgeBandings[0].id, overrides: {} },
    fronts: {
      c1: [{ id: 'a', height: 0.8, kind: 'door', hinge: 'left' }],
      c2: [{ id: 'b', height: 0.8, kind: 'door', hinge: 'right' }],
    },
  };
  const cajonera = {
    ...furnitureRow(),
    id: '77777777-7777-4777-8777-777777777777',
    type: 'drawer_unit',
    name: 'Cajonera',
    width: 0.5,
    height: 0.72,
    depth: 0.56,
    compartments: [{ id: 'c1', width: 0.5, sections: [{ id: 's1', height: 0.72 }] }],
    fronts: {
      c1: [0, 1, 2].map((i) => ({ id: `z${i}`, height: 0.24, kind: 'drawer' })),
    },
  };

  afterEach(() => jest.useRealTimers());

  it('la API y el motor dan el mismo documento y total', async () => {
    const now = new Date('2026-12-20T12:00:00.000Z');
    jest.useFakeTimers({
      now,
      doNotFake: [
        'nextTick',
        'setImmediate',
        'clearImmediate',
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'queueMicrotask',
        'hrtime',
        'performance',
      ],
    });
    const quoteSettings = {
      marginPct: 0.5,
      discountPct: 0.05,
      extras: [EXTRA],
    };
    const rows = [bajo, cajonera];
    const { service } = setup({ rows, quoteSettings, edgeBandings, hardware });
    (service as any).prisma.material.findMany = jest.fn().mockResolvedValue(materials);
    const api = await service.preview(PROJECT_ID);

    const catalog = toFurnitureCatalog(materials as any, edgeBandings as any, hardware as any);
    const modules = rows.map((r) => furnitureToCoreModule(r as any, catalog));
    const preview = buildClientQuotePreview({
      modules,
      catalog,
      business: {
        name: 'Taller Sur',
        taxId: '20-1',
        phone: null,
        email: null,
        address: null,
        logoDataUrl: null,
      },
      defaults: {
        laborRatePerHour: 10_000,
        minutesPerPiece: 6,
        minutesPerEdgeMeter: 1.5,
        minutesPerHardware: 5,
        marginPct: 0.4,
        vatRate: 0.21,
        validityDays: 15,
        paymentTerms: 'Contado',
        deliveryTerms: null,
        drawings: 'both',
      },
      settings: quoteSettings,
      client: { name: 'Ana', phone: null, email: null, address: null },
      projectName: 'Cocina',
      overrides: {},
      baseDate: now,
    });
    expect(api.document.lines).toHaveLength(2);
    for (const [i, line] of api.document.lines.entries()) {
      expect(line.drawings?.elevation).toContain('#aa5500');
      expect(line.drawings?.isometric).toContain('<svg');
      expect(preview.document.lines[i].drawings).toEqual(line.drawings);
    }
    expect(preview.document).toEqual(api.document);
    expect(preview.document.total).toBe(api.document.total);
    expect({ ...preview.internal, marginOnPricePct: 0 }).toEqual({
      ...api.internal,
      marginOnPricePct: 0,
    });
    expect(preview.internal.marginOnPricePct).toBeCloseTo(api.internal.marginOnPricePct, 9);
    expect(preview.labor).toEqual(api.labor);
  });
});

describe('ClientQuoteService.issue', () => {
  it('responde 404 si el proyecto no existe', async () => {
    const { service } = setup({ projectExists: false });
    await expect(service.issue(PROJECT_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('responde 400 sin muebles ni extras', async () => {
    const { service, issuedQuoteRepository } = setup({ rows: [] });
    await expect(service.issue(PROJECT_ID)).rejects.toBeInstanceOf(BadRequestException);
    expect(issuedQuoteRepository.create).not.toHaveBeenCalled();
  });

  it('emite con solo extras', async () => {
    const { service } = setup({ rows: [], quoteSettings: { extras: [EXTRA] } });
    const issued = await service.issue(PROJECT_ID);
    expect(issued.number).toBe(1);
    expect((issued.document as { subtotal: string }).subtotal).toBe('1000.00');
  });

  it('da números consecutivos y fecha de validez = emisión + días', async () => {
    const { service } = setup();
    const a = await service.issue(PROJECT_ID);
    const b = await service.issue(PROJECT_ID);
    expect(a.number).toBe(1);
    expect(b.number).toBe(2);
    expect((b.document as { number: number }).number).toBe(2);
    const days = (b.validUntil.getTime() - b.issuedAt.getTime()) / 86_400_000;
    expect(days).toBe(15);
    expect(b.total.toFixed(2)).toBe((b.document as { total: string }).total);
  });

  it('conserva total y documento al cambiar el precio; la vista previa cambia', async () => {
    const { service, state } = setup();
    const before = await service.preview(PROJECT_ID);
    const issued = await service.issue(PROJECT_ID);
    state.price = new Prisma.Decimal('48000');
    const after = await service.preview(PROJECT_ID);
    const stored = await service.findOne(issued.id);
    expect(after.document.total).not.toBe(before.document.total);
    expect((stored.document as { total: string }).total).toBe(before.document.total);
    expect(stored.total.toFixed(2)).toBe(before.document.total);
  });
});

describe('ClientQuoteService.issue: dibujos congelados', () => {
  it('guarda los dibujos y no cambian al modificar el mueble', async () => {
    const rows = [furnitureRow()];
    const { service } = setup({ rows });
    const before = (await service.preview(PROJECT_ID)).document.lines[0].drawings;
    const issued = await service.issue(PROJECT_ID);
    rows[0].width = 0.9;
    rows[0].compartments[0].width = 0.6;
    const after = (await service.preview(PROJECT_ID)).document.lines[0].drawings;
    const stored = (await service.findOne(issued.id)).document as {
      lines: { drawings?: unknown }[];
    };
    expect(before).toBeDefined();
    expect(after).not.toEqual(before);
    expect(stored.lines[0].drawings).toEqual(before);
  });
});

describe('ClientQuoteService.list, findOne y void', () => {
  it('lista por número descendente', async () => {
    const { service } = setup();
    await service.issue(PROJECT_ID);
    await service.issue(PROJECT_ID);
    const list = await service.findAllByProject(PROJECT_ID);
    expect(list.map((q) => q.number)).toEqual([2, 1]);
  });

  it('lista responde 404 si el proyecto no existe', async () => {
    const { service } = setup({ projectExists: false });
    await expect(service.findAllByProject(PROJECT_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('findOne responde 404 si no existe', async () => {
    const { service } = setup();
    await expect(service.findOne(PROJECT_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('anula y responde 409 la segunda vez; 404 si no existe', async () => {
    const { service } = setup();
    const issued = await service.issue(PROJECT_ID);
    const voided = await service.void(issued.id);
    expect(voided.voidedAt).toBeInstanceOf(Date);
    await expect(service.void(issued.id)).rejects.toBeInstanceOf(ConflictException);
    await expect(service.void(PROJECT_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('con una orden activa responde 409 y con la orden cancelada anula', async () => {
    const { service, orders } = setup();
    const issued = await service.issue(PROJECT_ID);
    const order = { issuedQuoteId: issued.id, status: 'confirmed' };
    orders.push(order);
    await expect(service.void(issued.id)).rejects.toBeInstanceOf(ConflictException);
    order.status = 'cancelled';
    expect((await service.void(issued.id)).voidedAt).toBeInstanceOf(Date);
  });
});
