import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreateProjectDto } from './create-project.dto';
import { UpdateProjectDto } from './update-project.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

function create(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: CreateProjectDto });
}

function update(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: UpdateProjectDto });
}

describe('CreateProjectDto / UpdateProjectDto: ajustes de corte', () => {
  it('acepta valores válidos y los límites exactos', async () => {
    await expect(create({ name: 'P' })).resolves.toBeDefined();
    await expect(create({ name: 'P', sawKerfM: 0.004, boardTrimM: 0.01 })).resolves.toBeDefined();
    await expect(update({ sawKerfM: 0, boardTrimM: 0 })).resolves.toBeDefined();
    await expect(update({ sawKerfM: 0.01, boardTrimM: 0.05 })).resolves.toBeDefined();
    await expect(update({})).resolves.toBeDefined();
  });

  it('rechaza una sierra de 0,02 y un refilado de 0,06', async () => {
    await expect(update({ sawKerfM: 0.02 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(update({ boardTrimM: 0.06 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ name: 'P', sawKerfM: 0.02 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rechaza valores negativos', async () => {
    await expect(update({ sawKerfM: -0.001 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(update({ boardTrimM: -0.001 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza null en el PATCH', async () => {
    await expect(update({ sawKerfM: null })).rejects.toBeInstanceOf(BadRequestException);
    await expect(update({ boardTrimM: null })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('UpdateProjectDto: cliente y ajustes del presupuesto', () => {
  const EXTRA_ID = '11111111-1111-4111-8111-111111111111';
  const extra = { id: EXTRA_ID, description: 'Flete', amount: 1500.5 };

  it('acepta los datos del cliente y los ajustes válidos', async () => {
    const out = (await update({
      clientName: 'Ana',
      clientPhone: '11 5555',
      clientEmail: 'ana@mail.com',
      clientAddress: 'Calle 1',
      quoteSettings: {
        marginPct: 0.4,
        discountPct: 0.1,
        vatRate: null,
        notes: 'Nota',
        extras: [extra],
      },
    })) as UpdateProjectDto;
    expect(out.clientName).toBe('Ana');
    expect(out.quoteSettings?.marginPct).toBe(0.4);
    expect(out.quoteSettings?.vatRate).toBeNull();
    expect(out.quoteSettings?.extras).toEqual([extra]);
  });

  it('acepta null en los datos del cliente para borrarlos', async () => {
    await expect(
      update({ clientName: null, clientPhone: null, clientEmail: null, clientAddress: null }),
    ).resolves.toBeDefined();
  });

  it('quoteSettings.drawings: acepta none, elevation, both y null; rechaza otro valor', async () => {
    for (const drawings of ['none', 'elevation', 'both', null]) {
      const out = (await update({ quoteSettings: { drawings } })) as UpdateProjectDto;
      expect(out.quoteSettings?.drawings).toBe(drawings);
    }
    await expect(update({ quoteSettings: { drawings: 'perspective' } })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rechaza quoteSettings null', async () => {
    await expect(update({ quoteSettings: null })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza marginPct negativo, descuento mayor a 1 y extra negativo', async () => {
    for (const quoteSettings of [
      { marginPct: -0.1 },
      { discountPct: 1.5 },
      { extras: [{ ...extra, amount: -1 }] },
      { extras: [{ ...extra, id: 'no-uuid' }] },
      { extras: [{ ...extra, description: '' }] },
      { extras: Array.from({ length: 31 }, () => extra) },
      { unknown: 1 },
    ]) {
      await expect(update({ quoteSettings })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('acepta un email a medio escribir o vacío y rechaza uno de 256 caracteres', async () => {
    await expect(update({ clientEmail: 'ana@' })).resolves.toBeDefined();
    await expect(update({ clientEmail: '' })).resolves.toBeDefined();
    await expect(update({ clientEmail: 'a'.repeat(256) })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('acepta una forma de pago de 2000 caracteres y rechaza una de 2001', async () => {
    await expect(
      update({ quoteSettings: { paymentTerms: 'a'.repeat(2000) } }),
    ).resolves.toBeDefined();
    await expect(
      update({ quoteSettings: { paymentTerms: 'a'.repeat(2001) } }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('UpdateProjectDto: stock del taller', () => {
  it('acepta useStock booleano', async () => {
    await expect(update({ useStock: true })).resolves.toMatchObject({ useStock: true });
    await expect(update({ useStock: false })).resolves.toMatchObject({ useStock: false });
  });

  it('rechaza null y textos, sin convertirlos en silencio', async () => {
    for (const useStock of [null, 'false', 'true', 0]) {
      await expect(update({ useStock })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('no acepta stockConsumption', async () => {
    for (const stockConsumption of [null, {}]) {
      await expect(update({ stockConsumption })).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
