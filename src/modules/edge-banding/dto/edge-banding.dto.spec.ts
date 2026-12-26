import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CATALOG_LIMITS } from '@core/catalogLimits';
import { CreateEdgeBandingDto } from './create-edge-banding.dto';
import { UpdateEdgeBandingDto } from './update-edge-banding.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

const create = (payload: unknown) =>
  pipe.transform(payload, { type: 'body', metatype: CreateEdgeBandingDto });
const update = (payload: unknown) =>
  pipe.transform(payload, { type: 'body', metatype: UpdateEdgeBandingDto });

const valid = { name: 'PVC 2 mm blanco', thickness: 0.002, pricePerMeter: 1200 };

describe('CreateEdgeBandingDto', () => {
  it('acepta un tapacanto válido con y sin opcionales', async () => {
    await expect(create(valid)).resolves.toBeDefined();
    await expect(
      create({ ...valid, code: 'pvc', height: 0.022, color: '#f5f5f0', discount: true }),
    ).resolves.toBeDefined();
  });

  it('rechaza espesor, alto y precio fuera de rango', async () => {
    await expect(create({ ...valid, thickness: 0.02 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ ...valid, thickness: 0 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ ...valid, height: 0.5 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ ...valid, pricePerMeter: -1 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(create({ ...valid, pricePerMeter: 1.234 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('acepta los límites exactos de espesor y alto', async () => {
    const { edgeThicknessM, edgeHeightM } = CATALOG_LIMITS;
    for (const thickness of [edgeThicknessM.min, edgeThicknessM.max]) {
      await expect(create({ ...valid, thickness })).resolves.toBeDefined();
    }
    for (const height of [edgeHeightM.min, edgeHeightM.max]) {
      await expect(create({ ...valid, height })).resolves.toBeDefined();
    }
  });

  it('rechaza espesor y alto apenas fuera de los límites del catálogo', async () => {
    const invalid = [
      { thickness: 0.00005 },
      { thickness: 0.011 },
      { height: 0.004 },
      { height: 0.11 },
    ];
    for (const patch of invalid) {
      await expect(create({ ...valid, ...patch })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('no convierte en silencio un texto en discount', async () => {
    await expect(create({ ...valid, discount: 'false' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const dto = (await create({ ...valid, discount: false })) as CreateEdgeBandingDto;
    expect(dto.discount).toBe(false);
  });

  it('rechaza un color que no es #rrggbb', async () => {
    await expect(create({ ...valid, color: 'blanco' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('UpdateEdgeBandingDto', () => {
  it('acepta un parcial válido y vacío', async () => {
    await expect(update({ name: 'Nuevo' })).resolves.toBeDefined();
    await expect(update({})).resolves.toBeDefined();
  });

  it('rechaza null en campos obligatorios y opcionales con valor por defecto', async () => {
    for (const field of ['name', 'thickness', 'pricePerMeter', 'height', 'color', 'discount']) {
      await expect(update({ [field]: null })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('permite limpiar el código con null', async () => {
    await expect(update({ code: null })).resolves.toBeDefined();
  });

  it('rechaza discount con un texto', async () => {
    await expect(update({ discount: 'false' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('CreateEdgeBandingDto / UpdateEdgeBandingDto: proveedor y rollo', () => {
  const supplierId = '66666666-6666-4666-8666-666666666666';
  const { rollLengthM, supplierCode } = CATALOG_LIMITS;

  it('acepta los campos nuevos, y null para borrarlos', async () => {
    const ok = [
      { supplierId, supplierCode: 'PVC-22', rollLengthM: rollLengthM.min },
      { rollLengthM: rollLengthM.max },
      { supplierId: null, supplierCode: null, rollLengthM: null },
    ];
    for (const patch of ok) {
      await expect(create({ ...valid, ...patch })).resolves.toMatchObject(patch);
      await expect(update(patch)).resolves.toMatchObject(patch);
    }
  });

  it('rechaza un rollo de 0,5 o fuera de límites, un supplierId o un código inválidos', async () => {
    const invalid = [
      { rollLengthM: 0.5 },
      { rollLengthM: rollLengthM.max + 1 },
      { rollLengthM: 'abc' },
      { supplierId: 'abc' },
      { supplierCode: 'a'.repeat(supplierCode.max + 1) },
    ];
    for (const patch of invalid) {
      await expect(create({ ...valid, ...patch })).rejects.toBeInstanceOf(BadRequestException);
      await expect(update(patch)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});

describe('CreateEdgeBandingDto / UpdateEdgeBandingDto: stock', () => {
  const { min, max } = CATALOG_LIMITS.stockMeters;

  it('acepta stockMeters en los límites y con hasta 2 decimales', async () => {
    for (const stockMeters of [min, 7.36, max]) {
      await expect(create({ ...valid, stockMeters })).resolves.toMatchObject({ stockMeters });
      await expect(update({ stockMeters })).resolves.toMatchObject({ stockMeters });
    }
  });

  it('rechaza stockMeters fuera de límites, con 3 decimales, null o que no es número', async () => {
    for (const stockMeters of [min - 1, max + 1, 1.234, null, 'abc']) {
      await expect(create({ ...valid, stockMeters })).rejects.toBeInstanceOf(BadRequestException);
      await expect(update({ stockMeters })).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
