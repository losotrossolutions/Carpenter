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
