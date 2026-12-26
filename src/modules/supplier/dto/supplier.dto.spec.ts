import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CATALOG_LIMITS } from '@core/catalogLimits';
import { CreateSupplierDto } from './create-supplier.dto';
import { UpdateSupplierDto } from './update-supplier.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

const BASE = { name: 'Maderera Sur' };
const OPTIONAL = ['phone', 'email', 'notes'];

function create(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: CreateSupplierDto });
}

function update(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: UpdateSupplierDto });
}

/** Mail válido de la longitud pedida (etiquetas de dominio de hasta 63). */
function emailOfLength(length: number): string {
  const label = 'a'.repeat(60);
  const domain = `${label}.${label}.${label}.com`;
  return `${'b'.repeat(length - domain.length - 1)}@${domain}`;
}

describe('CreateSupplierDto', () => {
  const { name, phone, email, notes } = CATALOG_LIMITS.supplier;

  it('acepta solo el nombre y también todos los campos', async () => {
    await expect(create(BASE)).resolves.toMatchObject(BASE);
    const full = { ...BASE, phone: '11 4444-5555', email: 'ventas@sur.com', notes: 'Lunes' };
    await expect(create(full)).resolves.toMatchObject(full);
  });

  it('acepta los límites exactos', async () => {
    await expect(
      create({
        name: 'a'.repeat(name.max),
        phone: '1'.repeat(phone.max),
        email: emailOfLength(Math.min(email.max, 240)),
        notes: 'n'.repeat(notes.max),
      }),
    ).resolves.toBeDefined();
  });

  it('rechaza un campo que pasa el límite', async () => {
    const invalid = [
      { name: 'a'.repeat(name.max + 1) },
      { phone: '1'.repeat(phone.max + 1) },
      { email: emailOfLength(email.max + 1) },
      { notes: 'n'.repeat(notes.max + 1) },
    ];
    for (const patch of invalid) {
      await expect(create({ ...BASE, ...patch })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('rechaza el nombre ausente, vacío, solo de espacios o null', async () => {
    for (const payload of [{}, { name: '' }, { name: '   ' }, { name: null }]) {
      await expect(create(payload)).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('rechaza un mail inválido y un campo desconocido', async () => {
    await expect(create({ ...BASE, email: 'ventas' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ ...BASE, cuit: '20-1' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('UpdateSupplierDto', () => {
  it('acepta un PATCH parcial', async () => {
    await expect(update({})).resolves.toBeDefined();
    await expect(update({ phone: '123' })).resolves.toMatchObject({ phone: '123' });
  });

  it('rechaza el nombre null, vacío o solo de espacios', async () => {
    for (const name of [null, '', '  ']) {
      await expect(update({ name })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('acepta null en teléfono, mail y notas para borrarlos', async () => {
    for (const field of OPTIONAL) {
      await expect(update({ [field]: null })).resolves.toMatchObject({ [field]: null });
    }
  });
});
