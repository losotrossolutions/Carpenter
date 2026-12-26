import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CATALOG_LIMITS } from '@core/catalogLimits';
import { CreateHardwareDto } from './create-hardware.dto';
import { UpdateHardwareDto } from './update-hardware.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

const create = (payload: unknown) =>
  pipe.transform(payload, { type: 'body', metatype: CreateHardwareDto });
const update = (payload: unknown) =>
  pipe.transform(payload, { type: 'body', metatype: UpdateHardwareDto });

const valid = { name: 'Manija barral 128 mm', kind: 'handle', price: 2600 };

describe('CreateHardwareDto', () => {
  it('acepta un herraje válido con y sin opcionales', async () => {
    await expect(create(valid)).resolves.toBeDefined();
    await expect(
      create({
        name: 'Corredera',
        kind: 'slide',
        price: 8800,
        code: 'slide-tel45-450',
        unit: 'pair',
        lengthM: 0.45,
        family: 'telescopica-45',
        sideClearanceM: 0.0125,
      }),
    ).resolves.toBeDefined();
  });

  it('rechaza un tipo o una unidad desconocidos', async () => {
    await expect(create({ ...valid, kind: 'tornillo' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(create({ ...valid, unit: 'caja' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza precios fuera de rango o con más de 2 decimales', async () => {
    await expect(create({ ...valid, price: -1 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ ...valid, price: 1.234 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ ...valid, price: 1_000_000_000 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rechaza un precio de texto que no es número', async () => {
    await expect(create({ ...valid, price: 'abc' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza largo, holgura y familia fuera de rango', async () => {
    await expect(create({ ...valid, lengthM: 0 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ ...valid, lengthM: 2.5 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ ...valid, sideClearanceM: -0.01 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(create({ ...valid, sideClearanceM: 0.06 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(create({ ...valid, family: '' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('aplica los límites de largo de corredera del catálogo', async () => {
    const { min, max } = CATALOG_LIMITS.slideLengthM;
    await expect(create({ ...valid, lengthM: min })).resolves.toBeDefined();
    await expect(create({ ...valid, lengthM: max })).resolves.toBeDefined();
    await expect(create({ ...valid, lengthM: 0.05 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza campos desconocidos y un nombre vacío', async () => {
    await expect(create({ ...valid, extra: 1 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ ...valid, name: '' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('UpdateHardwareDto', () => {
  it('acepta un parcial válido y vacío', async () => {
    await expect(update({ name: 'Nuevo' })).resolves.toBeDefined();
    await expect(update({})).resolves.toBeDefined();
  });

  it('rechaza null en nombre, tipo, precio y unidad', async () => {
    for (const field of ['name', 'kind', 'price', 'unit']) {
      await expect(update({ [field]: null })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('permite limpiar con null el código, el largo, la familia y la holgura', async () => {
    for (const field of ['code', 'lengthM', 'family', 'sideClearanceM']) {
      await expect(update({ [field]: null })).resolves.toBeDefined();
    }
  });

  it('rechaza un precio de texto que no es número', async () => {
    await expect(update({ price: 'abc' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('drilling en el DTO de herrajes', () => {
  const hinge = { name: 'Bisagra', kind: 'hinge', price: 900 };
  const { diameterM, depthM, distanceM, maxHoles } = CATALOG_LIMITS.drilling;
  const post = (drilling: unknown) => create({ ...hinge, drilling });
  const patch = (drilling: unknown) => update({ drilling });
  const rejected = async (drilling: unknown) => {
    await expect(post(drilling)).rejects.toBeInstanceOf(BadRequestException);
    await expect(patch(drilling)).rejects.toBeInstanceOf(BadRequestException);
  };
  const accepted = async (drilling: unknown) => {
    await expect(post(drilling)).resolves.toBeDefined();
    await expect(patch(drilling)).resolves.toBeDefined();
  };

  it('acepta null, un objeto vacío y los campos de cada tipo', async () => {
    await accepted(null);
    await accepted({});
    await accepted({ cupDiameterM: 0.035, plateSetbackM: 0.045, cupEdgeDistanceM: 0.0225 });
    await accepted({ axisHeightM: 0.03, holesFromFrontM: [0.037, 0.229, 0.453] });
    await accepted({ holesFromFrontM: null });
  });

  it.each([
    ['cupDiameterM', diameterM],
    ['plateHoleDiameterM', diameterM],
    ['holeDiameterM', diameterM],
    ['cupDepthM', depthM],
    ['plateHoleDepthM', depthM],
    ['holeDepthM', depthM],
    ['cupEdgeDistanceM', distanceM],
    ['endOffsetM', distanceM],
    ['plateSetbackM', distanceM],
    ['plateHoleSpacingM', distanceM],
    ['axisHeightM', distanceM],
  ])('aplica los límites de %s', async (field, { min, max }) => {
    await accepted({ [field]: min });
    await accepted({ [field]: max });
    await rejected({ [field]: min - 0.001 });
    await rejected({ [field]: max + 0.001 });
    await rejected({ [field]: null });
    await rejected({ [field]: 'abc' });
  });

  it('rechaza claves desconocidas, un array o un texto', async () => {
    await rejected({ otra: 1 });
    await rejected([]);
    await rejected([{ cupDepthM: 0.012 }]);
    await rejected('abc');
  });

  it('rechaza holesFromFrontM vacío, con demasiados valores o que no son distancias', async () => {
    const holes = (n: number) => Array.from({ length: n }, (_, i) => 0.01 * (i + 1));
    await accepted({ holesFromFrontM: holes(maxHoles) });
    await rejected({ holesFromFrontM: [] });
    await rejected({ holesFromFrontM: holes(maxHoles + 1) });
    await rejected({ holesFromFrontM: [-0.01] });
    await rejected({ holesFromFrontM: [0.037, null] });
    await rejected({ holesFromFrontM: ['abc'] });
    await rejected({ holesFromFrontM: 'abc' });
  });
});

describe('CreateHardwareDto / UpdateHardwareDto: proveedor y caja', () => {
  const supplierId = '66666666-6666-4666-8666-666666666666';
  const { packQty, supplierCode } = CATALOG_LIMITS;

  it('acepta los campos nuevos, y null para borrarlos', async () => {
    const ok = [
      { supplierId, supplierCode: 'BIS-35', packQty: packQty.min },
      { packQty: packQty.max },
      { supplierId: null, supplierCode: null, packQty: null },
    ];
    for (const patch of ok) {
      await expect(create({ ...valid, ...patch })).resolves.toMatchObject(patch);
      await expect(update(patch)).resolves.toMatchObject(patch);
    }
  });

  it('rechaza packQty 0, 2,5 o excesivo, y un supplierId o un código inválidos', async () => {
    const invalid = [
      { packQty: 0 },
      { packQty: 2.5 },
      { packQty: packQty.max + 1 },
      { supplierId: 'abc' },
      { supplierCode: 'a'.repeat(supplierCode.max + 1) },
    ];
    for (const patch of invalid) {
      await expect(create({ ...valid, ...patch })).rejects.toBeInstanceOf(BadRequestException);
      await expect(update(patch)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});

describe('CreateHardwareDto / UpdateHardwareDto: stock', () => {
  const { min, max } = CATALOG_LIMITS.stockQty;

  it('acepta stockQty en los límites', async () => {
    for (const stockQty of [min, max]) {
      await expect(create({ ...valid, stockQty })).resolves.toMatchObject({ stockQty });
      await expect(update({ stockQty })).resolves.toMatchObject({ stockQty });
    }
  });

  it('rechaza stockQty fuera de límites, con decimales, null o que no es número', async () => {
    for (const stockQty of [min - 1, max + 1, 1.5, null, 'abc']) {
      await expect(create({ ...valid, stockQty })).rejects.toBeInstanceOf(BadRequestException);
      await expect(update({ stockQty })).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
