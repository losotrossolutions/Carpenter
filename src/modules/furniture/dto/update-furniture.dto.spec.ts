import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UpdateFurnitureDto } from './update-furniture.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

function run(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: UpdateFurnitureDto });
}

describe('UpdateFurnitureDto', () => {
  it('acepta un parcial válido', async () => {
    await expect(run({ width: 0.7 })).resolves.toBeDefined();
    await expect(run({})).resolves.toBeDefined();
  });

  it('rechaza null en width y en compartments', async () => {
    await expect(run({ width: null })).rejects.toBeInstanceOf(BadRequestException);
    await expect(run({ compartments: null })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza construction null y acepta omitirla', async () => {
    await expect(run({ construction: null })).rejects.toBeInstanceOf(BadRequestException);
    await expect(run({ posX: 1 })).resolves.toBeDefined();
  });

  describe('edgeConfig', () => {
    const EDGE = '55555555-5555-4555-8555-555555555555';
    const cfg = { defaultEdgeBandingId: null, overrides: { 'panel-left': { L1: EDGE, L2: null } } };

    it('acepta una config válida y conserva los null anidados', async () => {
      const out = (await run({ edgeConfig: cfg })) as UpdateFurnitureDto;
      expect(out.edgeConfig).toEqual(cfg);
      expect(out.edgeConfig?.defaultEdgeBandingId).toBeNull();
    });

    it('rechaza null, lado desconocido, valor no uuid y config incompleta', async () => {
      for (const edgeConfig of [
        null,
        { ...cfg, overrides: { 'panel-left': { X: EDGE } } },
        { ...cfg, overrides: { 'panel-left': { L1: 'no-uuid' } } },
        { defaultEdgeBandingId: null },
        { overrides: {} },
      ]) {
        await expect(run({ edgeConfig })).rejects.toBeInstanceOf(BadRequestException);
      }
    });
  });

  it('acepta fronts, conserva su forma y rechaza null o una zona inválida', async () => {
    const fronts = { c1: [{ id: 'z1', height: 0.8, kind: 'door', hinge: 'right' }] };
    const out = (await run({ fronts })) as UpdateFurnitureDto;
    expect(out.fronts).toEqual(fronts);
    await expect(run({ fronts: null })).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      run({ fronts: { c1: [{ id: 'z1', height: 0.8, kind: 'door', hinge: 'up' }] } }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('laborMinutesOverride acepta un número o null y rechaza fuera de rango', async () => {
    await expect(run({ laborMinutesOverride: 120 })).resolves.toBeDefined();
    await expect(run({ laborMinutesOverride: null })).resolves.toBeDefined();
    await expect(run({ laborMinutesOverride: 0 })).resolves.toBeDefined();
    await expect(run({ laborMinutesOverride: -1 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(run({ laborMinutesOverride: 100_001 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('sigue aceptando name null', async () => {
    await expect(run({ name: null })).resolves.toBeDefined();
  });
});
