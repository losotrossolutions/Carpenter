import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CATALOG_LIMITS } from '@core/catalogLimits';
import { CreateOffcutDto } from './create-offcut.dto';
import { UpdateOffcutDto } from './update-offcut.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

const BASE = { materialId: '11111111-1111-4111-8111-111111111111', lengthM: 0.9, widthM: 0.6 };

function create(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: CreateOffcutDto });
}

function update(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: UpdateOffcutDto });
}

describe('CreateOffcutDto', () => {
  const { qty, note } = CATALOG_LIMITS.offcut;

  it('acepta lo obligatorio y también cantidad y nota en sus límites', async () => {
    await expect(create(BASE)).resolves.toMatchObject(BASE);
    for (const full of [
      { ...BASE, qty: qty.min, note: null },
      { ...BASE, qty: qty.max, note: 'n'.repeat(note.max) },
    ]) {
      await expect(create(full)).resolves.toMatchObject(full);
    }
  });

  it('rechaza un obligatorio ausente, null o inválido', async () => {
    const invalid = [
      { materialId: undefined },
      { materialId: 'melamina' },
      { lengthM: undefined },
      { lengthM: null },
      { widthM: undefined },
      { widthM: 'ancho' },
    ];
    for (const patch of invalid) {
      await expect(create({ ...BASE, ...patch })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('rechaza una cantidad o una nota fuera de límites', async () => {
    const invalid = [
      { qty: qty.min - 1 },
      { qty: qty.max + 1 },
      { qty: 1.5 },
      { qty: null },
      { note: 'n'.repeat(note.max + 1) },
    ];
    for (const patch of invalid) {
      await expect(create({ ...BASE, ...patch })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('no acepta sourceProjectId ni campos desconocidos', async () => {
    for (const patch of [{ sourceProjectId: BASE.materialId }, { area: 1 }]) {
      await expect(create({ ...BASE, ...patch })).rejects.toBeInstanceOf(BadRequestException);
      await expect(update(patch)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});

describe('UpdateOffcutDto', () => {
  it('acepta un PATCH parcial y null solo en la nota', async () => {
    await expect(update({})).resolves.toBeDefined();
    await expect(update({ qty: 3 })).resolves.toMatchObject({ qty: 3 });
    await expect(update({ note: null })).resolves.toMatchObject({ note: null });
    for (const field of ['materialId', 'lengthM', 'widthM', 'qty']) {
      await expect(update({ [field]: null })).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
