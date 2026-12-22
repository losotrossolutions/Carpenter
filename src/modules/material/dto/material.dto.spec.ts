import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreateMaterialDto } from './create-material.dto';
import { UpdateMaterialDto } from './update-material.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

const BASE = { name: 'Roble', price: 52000.5 };

function create(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: CreateMaterialDto });
}

function update(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: UpdateMaterialDto });
}

describe('CreateMaterialDto / UpdateMaterialDto: veta y placa', () => {
  it('acepta hasGrain y la placa dentro de los límites', async () => {
    const out = (await create({
      ...BASE,
      hasGrain: true,
      boardWidth: 2.75,
      boardHeight: 1.83,
    })) as CreateMaterialDto;
    expect(out.hasGrain).toBe(true);
    await expect(create(BASE)).resolves.toBeDefined();
  });

  it('acepta los límites exactos de 0,3 y 4', async () => {
    await expect(create({ ...BASE, boardWidth: 0.3, boardHeight: 4 })).resolves.toBeDefined();
  });

  it('rechaza una placa de 0,29 o de 4,01', async () => {
    for (const field of ['boardWidth', 'boardHeight']) {
      await expect(create({ ...BASE, [field]: 0.29 })).rejects.toBeInstanceOf(BadRequestException);
      await expect(create({ ...BASE, [field]: 4.01 })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('rechaza null en el PATCH de hasGrain, boardWidth y boardHeight', async () => {
    for (const field of ['hasGrain', 'boardWidth', 'boardHeight']) {
      await expect(update({ [field]: null })).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(update({ hasGrain: false })).resolves.toBeDefined();
  });
});
