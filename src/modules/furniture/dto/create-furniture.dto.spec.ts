import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreateFurnitureDto } from './create-furniture.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

function validPayload(): Record<string, unknown> {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    projectId: '11111111-1111-4111-8111-111111111111',
    type: 'base_cabinet',
    name: 'Bajo cocina',
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    hasBackPanel: true,
    posX: 1,
    posZ: -1,
    frameColor: '#8b7355',
    compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.7 }] }],
    materialConfig: {
      defaultMaterialId: '33333333-3333-4333-8333-333333333333',
      overrides: { panels: {}, shelves: {}, compartments: {} },
    },
  };
}

function run(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: CreateFurnitureDto });
}

describe('CreateFurnitureDto', () => {
  it('acepta un payload válido', async () => {
    await expect(run(validPayload())).resolves.toBeDefined();
  });

  it('rechaza campos no declarados', async () => {
    await expect(run({ ...validPayload(), extra: 1 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    ['width', 0],
    ['width', 100],
    ['height', -1],
    ['depth', 100],
    ['thickness', 5],
    ['posX', 9],
    ['posZ', -9],
    ['type', 'sofa'],
    ['frameColor', 'red'],
    ['frameColor', '#fff'],
    ['id', 'no-uuid'],
    ['projectId', 'no-uuid'],
  ])('rechaza %s = %p', async (field, value) => {
    await expect(run({ ...validPayload(), [field]: value })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  describe('construction', () => {
    const MAT = '33333333-3333-4333-8333-333333333333';

    function construction(
      back: Record<string, unknown> = {},
      shelves: Record<string, unknown> = {},
    ): Record<string, unknown> {
      return {
        back: {
          type: 'grooved',
          thickness: 0.003,
          grooveDepth: 0.008,
          grooveOffset: 0.015,
          materialId: MAT,
          ...back,
        },
        shelves: { frontSetback: 0.02, widthClearance: 0.001, ...shelves },
      };
    }

    it('acepta una construcción válida y su omisión', async () => {
      await expect(
        run({ ...validPayload(), construction: construction() }),
      ).resolves.toBeDefined();
      await expect(run(validPayload())).resolves.toBeDefined();
    });

    it('acepta una trasera sin materialId', async () => {
      const c = construction();
      delete (c.back as Record<string, unknown>).materialId;
      await expect(run({ ...validPayload(), construction: c })).resolves.toBeDefined();
    });

    it('acepta los valores exactos de los límites', async () => {
      await expect(
        run({
          ...validPayload(),
          construction: construction(
            { thickness: 0.002, grooveDepth: 0.015, grooveOffset: 0 },
            { frontSetback: 0.1, widthClearance: 0.005 },
          ),
        }),
      ).resolves.toBeDefined();
      await expect(
        run({
          ...validPayload(),
          construction: construction(
            { thickness: 0.02, grooveDepth: 0.002, grooveOffset: 0.05 },
            { frontSetback: 0, widthClearance: 0 },
          ),
        }),
      ).resolves.toBeDefined();
    });

    it('rechaza null', async () => {
      await expect(run({ ...validPayload(), construction: null })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it.each([
      ['tipo desconocido', construction({ type: 'glued' })],
      ['espesor 0.001', construction({ thickness: 0.001 })],
      ['espesor 0.03', construction({ thickness: 0.03 })],
      ['frontSetback 0.2', construction({}, { frontSetback: 0.2 })],
      ['widthClearance 0.01', construction({}, { widthClearance: 0.01 })],
      ['grooveDepth 0.001', construction({ grooveDepth: 0.001 })],
      ['grooveOffset 0.06', construction({ grooveOffset: 0.06 })],
      ['campo extra', { ...construction(), extra: 1 }],
      ['campo extra en back', construction({ extra: 1 })],
      ['falta shelves', { back: construction().back }],
      ['falta back', { shelves: construction().shelves }],
      ['materialId no uuid', construction({ materialId: 'no-uuid' })],
    ])('rechaza %s', async (_name, value) => {
      await expect(run({ ...validPayload(), construction: value })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('edgeConfig', () => {
    const EDGE = '55555555-5555-4555-8555-555555555555';

    function edgeConfig(over: Record<string, unknown> = {}): Record<string, unknown> {
      return {
        defaultEdgeBandingId: EDGE,
        overrides: { 'panel-left': { L1: EDGE, A2: null } },
        ...over,
      };
    }

    it('acepta una config válida, la omisión y el defecto null, y conserva los null', async () => {
      const out = (await run({ ...validPayload(), edgeConfig: edgeConfig() })) as CreateFurnitureDto;
      expect(out.edgeConfig?.overrides).toEqual({ 'panel-left': { L1: EDGE, A2: null } });
      expect(Object.getPrototypeOf(out.edgeConfig?.overrides)).toBe(Object.prototype);
      await expect(run(validPayload())).resolves.toBeDefined();
      await expect(
        run({ ...validPayload(), edgeConfig: edgeConfig({ defaultEdgeBandingId: null }) }),
      ).resolves.toBeDefined();
    });

    it('rechaza edgeConfig null', async () => {
      await expect(run({ ...validPayload(), edgeConfig: null })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it.each([
      ['lado desconocido', edgeConfig({ overrides: { 'panel-left': { L3: EDGE } } })],
      ['valor no uuid', edgeConfig({ overrides: { 'panel-left': { L1: 'no-uuid' } } })],
      ['valor numérico', edgeConfig({ overrides: { 'panel-left': { L1: 1 } } })],
      ['lados como array', edgeConfig({ overrides: { 'panel-left': [EDGE] } })],
      ['clave vacía', edgeConfig({ overrides: { '': { L1: EDGE } } })],
      ['clave de más de 200 caracteres', edgeConfig({ overrides: { ['x'.repeat(201)]: {} } })],
      ['overrides como array', edgeConfig({ overrides: [] })],
      ['sin overrides', { defaultEdgeBandingId: EDGE }],
      ['sin defecto', { overrides: {} }],
      ['defecto no uuid', edgeConfig({ defaultEdgeBandingId: 'no-uuid' })],
      ['campo extra', edgeConfig({ extra: 1 })],
    ])('rechaza %s', async (_name, value) => {
      await expect(run({ ...validPayload(), edgeConfig: value })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rechaza más de 500 paneles', async () => {
      const overrides: Record<string, unknown> = {};
      for (let i = 0; i < 501; i++) overrides[`p${i}`] = {};
      await expect(
        run({ ...validPayload(), edgeConfig: edgeConfig({ overrides }) }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  it('rechaza vanos vacíos o sin secciones', async () => {
    await expect(run({ ...validPayload(), compartments: [] })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      run({ ...validPayload(), compartments: [{ id: 'c1', width: 0.6, sections: [] }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza materialConfig mal formado', async () => {
    await expect(
      run({
        ...validPayload(),
        materialConfig: { defaultMaterialId: 'x', overrides: { panels: {}, shelves: {}, compartments: {} } },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      run({
        ...validPayload(),
        materialConfig: { defaultMaterialId: '33333333-3333-4333-8333-333333333333' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
