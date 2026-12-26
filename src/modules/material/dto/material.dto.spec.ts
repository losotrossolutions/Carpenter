import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CATALOG_LIMITS } from '@core/catalogLimits';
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

describe('CreateMaterialDto: límites del catálogo', () => {
  const { boardThicknessM, boardSideM, price, name, code } = CATALOG_LIMITS;

  it('acepta los límites exactos', async () => {
    for (const thickness of [boardThicknessM.min, boardThicknessM.max]) {
      await expect(create({ ...BASE, thickness })).resolves.toBeDefined();
    }
    await expect(
      create({
        name: 'a'.repeat(name.max),
        code: 'c'.repeat(code.max),
        price: price.max,
        boardWidth: boardSideM.min,
        boardHeight: boardSideM.max,
      }),
    ).resolves.toBeDefined();
  });

  it('rechaza espesor, placa, precio, nombre y código fuera de rango', async () => {
    const invalid = [
      { thickness: 0.11 },
      { thickness: 0.0005 },
      { boardWidth: boardSideM.min - 0.01 },
      { boardHeight: boardSideM.max + 0.01 },
      { price: 0 },
      { price: price.max + 1 },
      { name: 'a'.repeat(name.max + 1) },
      { code: 'c'.repeat(code.max + 1) },
    ];
    for (const patch of invalid) {
      await expect(create({ ...BASE, ...patch })).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});

describe('CreateMaterialDto / UpdateMaterialDto: proveedor', () => {
  const supplierId = '66666666-6666-4666-8666-666666666666';
  const { max } = CATALOG_LIMITS.supplierCode;

  it('acepta supplierId y supplierCode, y null para borrarlos', async () => {
    const ok = [
      { supplierId, supplierCode: 'a'.repeat(max) },
      { supplierId: null, supplierCode: null },
    ];
    for (const patch of ok) {
      await expect(create({ ...BASE, ...patch })).resolves.toMatchObject(patch);
      await expect(update(patch)).resolves.toMatchObject(patch);
    }
  });

  it('rechaza un supplierId que no es UUID y un supplierCode largo o que no es texto', async () => {
    const invalid = [
      { supplierId: 'abc' },
      { supplierId: '' },
      { supplierCode: 'a'.repeat(max + 1) },
    ];
    for (const patch of invalid) {
      await expect(create({ ...BASE, ...patch })).rejects.toBeInstanceOf(BadRequestException);
      await expect(update(patch)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});

describe('CreateMaterialDto / UpdateMaterialDto: stock', () => {
  const { min, max } = CATALOG_LIMITS.stockSheets;

  it('acepta stockSheets en los límites', async () => {
    for (const stockSheets of [min, max]) {
      await expect(create({ ...BASE, stockSheets })).resolves.toMatchObject({ stockSheets });
      await expect(update({ stockSheets })).resolves.toMatchObject({ stockSheets });
    }
  });

  it('rechaza stockSheets fuera de límites, con decimales, null o que no es número', async () => {
    for (const stockSheets of [min - 1, max + 1, 1.5, null, 'abc']) {
      await expect(create({ ...BASE, stockSheets })).rejects.toBeInstanceOf(BadRequestException);
      await expect(update({ stockSheets })).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
