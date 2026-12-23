import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreatePriceAdjustmentDto } from './create-price-adjustment.dto';
import { PriceChangesQueryDto } from './price-changes-query.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

const ID = '3f2b8c1e-9a4d-4e6f-b1c2-7d8e9f0a1b2c';
const BASE = { percent: 10, roundTo: 10, targets: { materials: 'all' } };

function create(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: CreatePriceAdjustmentDto });
}

function query(payload: unknown) {
  return pipe.transform(payload, { type: 'query', metatype: PriceChangesQueryDto });
}

describe('CreatePriceAdjustmentDto', () => {
  it('acepta un pedido válido y conserva el alcance', async () => {
    const targets = { materials: 'all', edgeBandings: [ID], hardware: [] };

    const dto = (await create({ ...BASE, targets, dryRun: true })) as CreatePriceAdjustmentDto;

    expect({ ...dto.targets }).toEqual(targets);
    expect(dto.dryRun).toBe(true);
  });

  it('acepta los límites de percent y los cuatro pasos', async () => {
    for (const percent of [-90, 1000, 12.125]) {
      await expect(create({ ...BASE, percent })).resolves.toBeDefined();
    }
    for (const roundTo of [0.01, 1, 10, 100]) {
      await expect(create({ ...BASE, roundTo })).resolves.toBeDefined();
    }
  });

  it.each([
    { percent: -95 },
    { percent: 1001 },
    { percent: 1.2345 },
    { percent: null },
    { roundTo: 5 },
    { targets: {} },
    { targets: { materials: [] } },
    { targets: undefined },
    { targets: 'all' },
    { targets: { materials: 'todos' } },
    { targets: { materials: null, hardware: 'all' } },
    { targets: { edgeBandings: null, hardware: 'all' } },
    { targets: { materials: 'all', hardware: null } },
    { targets: { materials: ['no-es-uuid'] } },
    { targets: { materials: 'all', otros: 'all' } },
    { extra: 1 },
  ])('responde 400 con %j', async (patch) => {
    await expect(create({ ...BASE, ...patch })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('PriceChangesQueryDto', () => {
  it('acepta los tres catálogos', async () => {
    for (const entity of ['material', 'edgeBanding', 'hardware']) {
      await expect(query({ entity, entityId: ID })).resolves.toBeDefined();
    }
  });

  it('rechaza otro catálogo o un id que no es UUID', async () => {
    for (const payload of [
      { entity: 'module', entityId: ID },
      { entity: 'material', entityId: 'x' },
      { entity: 'material' },
    ]) {
      await expect(query(payload)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
