import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CatalogRepository } from '../domain/catalog.repository';
import { CatalogService } from './catalog.service';

const dec = (v: number | string) => new Prisma.Decimal(v);
const CREATED_AT = new Date('2026-12-22T10:00:00Z');

const ITEMS = [
  { entity: 'material', entityId: 'm1', name: 'Melamina blanca', price: dec('24000') },
  { entity: 'hardware', entityId: 'h1', name: 'Bisagra', price: dec('1800') },
];

const adjustment = {
  id: 'a1',
  createdAt: CREATED_AT,
  percent: dec('12'),
  roundTo: dec('10'),
  targets: { materials: 'all' },
  undoneAt: null,
};

function setup() {
  const repository = {
    findItems: jest.fn().mockResolvedValue(ITEMS),
    applyAdjustment: jest.fn().mockResolvedValue(adjustment),
    findAdjustments: jest.fn().mockResolvedValue([{ ...adjustment, _count: { changes: 15 } }]),
    findAdjustmentById: jest.fn(),
    undoAdjustment: jest.fn(),
    findPriceChanges: jest.fn().mockResolvedValue([
      {
        id: 'c1',
        createdAt: CREATED_AT,
        entity: 'material',
        entityId: 'm1',
        oldPrice: dec('24000'),
        newPrice: dec('26880'),
        adjustmentId: null,
        isUndo: false,
      },
    ]),
    findLatestPriceChanges: jest.fn().mockResolvedValue([
      {
        id: 'c2',
        createdAt: CREATED_AT,
        entity: 'hardware',
        entityId: 'h1',
        oldPrice: dec('1800'),
        newPrice: dec('2020.5'),
        adjustmentId: 'a1',
        isUndo: false,
      },
    ]),
  };
  const service = new CatalogService(repository as unknown as CatalogRepository);
  return { service, repository };
}

const DTO = { percent: 12, roundTo: 10, targets: { materials: 'all' as const, hardware: ['h1'] } };

const CHANGES = [
  {
    entity: 'material',
    entityId: 'm1',
    name: 'Melamina blanca',
    oldPrice: '24000.00',
    newPrice: '26880.00',
  },
  { entity: 'hardware', entityId: 'h1', name: 'Bisagra', oldPrice: '1800.00', newPrice: '2020.00' },
];

describe('CatalogService: ajuste masivo', () => {
  it('con dryRun devuelve los cambios como strings y no escribe nada', async () => {
    const { service, repository } = setup();

    const result = await service.createAdjustment({ ...DTO, dryRun: true });

    expect(result).toEqual({ changes: CHANGES });
    expect(repository.applyAdjustment).not.toHaveBeenCalled();
  });

  it('el ajuste real devuelve los mismos cambios, junto con el ajuste', async () => {
    const { service, repository } = setup();

    const result = await service.createAdjustment(DTO);

    expect(result).toEqual({
      adjustment: {
        id: 'a1',
        createdAt: CREATED_AT,
        percent: '12',
        roundTo: '10.00',
        targets: { materials: 'all' },
        undoneAt: null,
      },
      changes: CHANGES,
    });
    expect(repository.findItems).toHaveBeenCalledWith(DTO.targets);
    expect(repository.applyAdjustment).toHaveBeenCalledTimes(1);
    const [data] = repository.applyAdjustment.mock.calls[0];
    expect(data).toMatchObject({ percent: 12, roundTo: 10, targets: DTO.targets });
    expect(data.changes.map((c: { newPrice: Prisma.Decimal }) => c.newPrice.toFixed(2))).toEqual([
      '26880.00',
      '2020.00',
    ]);
  });

  it.each([true, false])(
    'responde 400 si un precio nuevo supera el máximo (dryRun: %s)',
    async (dryRun) => {
      const { service, repository } = setup();
      repository.findItems.mockResolvedValue([{ ...ITEMS[0], price: dec('999999999') }, ITEMS[1]]);

      await expect(
        service.createAdjustment({ ...DTO, percent: 1000, dryRun }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.applyAdjustment).not.toHaveBeenCalled();
    },
  );

  it.each([{}, { materials: [] }, { materials: [], edgeBandings: [], hardware: [] }])(
    'responde 400 con un alcance vacío: %j',
    async (targets) => {
      const { service, repository } = setup();

      await expect(service.createAdjustment({ ...DTO, targets })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repository.applyAdjustment).not.toHaveBeenCalled();
    },
  );

  it.each([
    { materials: ['m1', 'no-existe'] },
    { edgeBandings: ['no-existe'] },
    // el id existe, pero en otro catálogo
    { hardware: ['m1'] },
  ])('responde 400 con un id inexistente: %j', async (targets) => {
    const { service, repository } = setup();

    await expect(service.createAdjustment({ ...DTO, targets })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repository.applyAdjustment).not.toHaveBeenCalled();
  });
});

describe('CatalogService: listado e historial', () => {
  it('lista los últimos 50 ajustes con la cantidad de cambios y undoneAt', async () => {
    const { service, repository } = setup();

    const result = await service.findAdjustments();

    expect(repository.findAdjustments).toHaveBeenCalledWith(50);
    expect(result).toEqual([
      {
        id: 'a1',
        createdAt: CREATED_AT,
        percent: '12',
        roundTo: '10.00',
        targets: { materials: 'all' },
        undoneAt: null,
        changeCount: 15,
      },
    ]);
  });

  it('devuelve el historial de un ítem (50) con los importes como strings', async () => {
    const { service, repository } = setup();

    const result = await service.findPriceChanges({ entity: 'material', entityId: 'm1' });

    expect(repository.findPriceChanges).toHaveBeenCalledWith('material', 'm1', 50);
    expect(result).toEqual([
      {
        id: 'c1',
        createdAt: CREATED_AT,
        entity: 'material',
        entityId: 'm1',
        oldPrice: '24000.00',
        newPrice: '26880.00',
        adjustmentId: null,
        isUndo: false,
      },
    ]);
  });

  it('devuelve el último cambio de cada ítem con importes de dos decimales', async () => {
    const { service } = setup();

    const result = await service.findLatestPriceChanges();

    expect(result).toEqual([
      {
        id: 'c2',
        createdAt: CREATED_AT,
        entity: 'hardware',
        entityId: 'h1',
        oldPrice: '1800.00',
        newPrice: '2020.50',
        adjustmentId: 'a1',
        isUndo: false,
      },
    ]);
  });
});

describe('CatalogService: deshacer un ajuste', () => {
  const RESULT = {
    restored: [
      {
        entity: 'material',
        entityId: 'm1',
        name: 'Melamina blanca',
        oldPrice: dec('26880'),
        newPrice: dec('24000'),
      },
    ],
    skipped: [{ entity: 'hardware', entityId: 'h1', name: 'Bisagra', reason: 'changed' }],
  };

  it('devuelve lo restaurado como strings y la bisagra editada en skipped', async () => {
    const { service, repository } = setup();
    repository.findAdjustmentById.mockResolvedValue({ ...adjustment, changes: [] });
    repository.undoAdjustment.mockResolvedValue(RESULT);

    const result = await service.undoAdjustment('a1');

    expect(repository.undoAdjustment).toHaveBeenCalledWith('a1');
    expect(result).toEqual({
      restored: [
        {
          entity: 'material',
          entityId: 'm1',
          name: 'Melamina blanca',
          oldPrice: '26880.00',
          newPrice: '24000.00',
        },
      ],
      skipped: RESULT.skipped,
    });
  });

  it('responde 404 si el ajuste no existe', async () => {
    const { service, repository } = setup();
    repository.findAdjustmentById.mockResolvedValue(null);

    await expect(service.undoAdjustment('a1')).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.undoAdjustment).not.toHaveBeenCalled();
  });

  it('responde 409 si ya estaba deshecho', async () => {
    const { service, repository } = setup();
    repository.findAdjustmentById.mockResolvedValue({
      ...adjustment,
      undoneAt: CREATED_AT,
      changes: [],
    });
    repository.undoAdjustment.mockResolvedValue(null);

    await expect(service.undoAdjustment('a1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('responde 409 si otro pedido lo deshizo entretanto', async () => {
    const { service, repository } = setup();
    repository.findAdjustmentById.mockResolvedValue({ ...adjustment, changes: [] });
    repository.undoAdjustment.mockResolvedValue(null);

    await expect(service.undoAdjustment('a1')).rejects.toBeInstanceOf(ConflictException);
  });
});
