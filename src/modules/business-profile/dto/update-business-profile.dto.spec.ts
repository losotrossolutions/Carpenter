import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateBusinessProfileDto } from './update-business-profile.dto';

const PNG = 'data:image/png;base64,';

async function errorsOf(plain: object): Promise<string[]> {
  const errors = await validate(plainToInstance(UpdateBusinessProfileDto, plain), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.map((e) => e.property);
}

describe('UpdateBusinessProfileDto', () => {
  it('acepta un cuerpo vacío', async () => {
    expect(await errorsOf({})).toEqual([]);
  });

  it('acepta logos png y jpeg', async () => {
    const data = Buffer.from('hola').toString('base64');
    expect(await errorsOf({ logoDataUrl: `${PNG}${data}` })).toEqual([]);
    expect(await errorsOf({ logoDataUrl: `data:image/jpeg;base64,${data}` })).toEqual([]);
  });

  it('acepta null para borrar textos y logo', async () => {
    expect(await errorsOf({ logoDataUrl: null, taxId: null, paymentTerms: null })).toEqual([]);
  });

  it('rechaza un logo gif', async () => {
    const data = Buffer.from('hola').toString('base64');
    expect(await errorsOf({ logoDataUrl: `data:image/gif;base64,${data}` })).toEqual([
      'logoDataUrl',
    ]);
  });

  it('rechaza un logo de más de 300 KB y acepta uno de 300 KB', async () => {
    const ok = Buffer.alloc(300 * 1024).toString('base64');
    const big = Buffer.alloc(300 * 1024 + 1).toString('base64');
    expect(await errorsOf({ logoDataUrl: `${PNG}${ok}` })).toEqual([]);
    expect(await errorsOf({ logoDataUrl: `${PNG}${big}` })).toEqual(['logoDataUrl']);
  });

  it('rechaza base64 inválido', async () => {
    expect(await errorsOf({ logoDataUrl: `${PNG}@@@no es base64` })).toEqual(['logoDataUrl']);
    expect(await errorsOf({ logoDataUrl: 'hola' })).toEqual(['logoDataUrl']);
  });

  it('rechaza valores fuera de los límites', async () => {
    expect(await errorsOf({ marginPct: -0.1 })).toEqual(['marginPct']);
    expect(await errorsOf({ marginPct: 5.1 })).toEqual(['marginPct']);
    expect(await errorsOf({ vatRate: 0.31 })).toEqual(['vatRate']);
    expect(await errorsOf({ validityDays: 0 })).toEqual(['validityDays']);
    expect(await errorsOf({ validityDays: 366 })).toEqual(['validityDays']);
    expect(await errorsOf({ laborRatePerHour: -1 })).toEqual(['laborRatePerHour']);
    expect(await errorsOf({ minutesPerPiece: 601 })).toEqual(['minutesPerPiece']);
    expect(await errorsOf({ minutesPerEdgeMeter: -1 })).toEqual(['minutesPerEdgeMeter']);
    expect(await errorsOf({ minutesPerHardware: 601 })).toEqual(['minutesPerHardware']);
  });

  it('acepta un email a medio escribir y rechaza un plazo de entrega de 2001 caracteres', async () => {
    expect(await errorsOf({ email: 'a@' })).toEqual([]);
    expect(await errorsOf({ deliveryTerms: 'a'.repeat(2000) })).toEqual([]);
    expect(await errorsOf({ deliveryTerms: 'a'.repeat(2001) })).toEqual(['deliveryTerms']);
  });

  it('quoteDrawings: acepta none, elevation y both; rechaza otro texto y null', async () => {
    for (const quoteDrawings of ['none', 'elevation', 'both']) {
      expect(await errorsOf({ quoteDrawings })).toEqual([]);
    }
    expect(await errorsOf({ quoteDrawings: 'perspective' })).toEqual(['quoteDrawings']);
    expect(await errorsOf({ quoteDrawings: '' })).toEqual(['quoteDrawings']);
    expect(await errorsOf({ quoteDrawings: null })).toEqual(['quoteDrawings']);
  });

  it('rechaza null en campos obligatorios', async () => {
    expect(await errorsOf({ name: null })).toEqual(['name']);
    expect(await errorsOf({ marginPct: null })).toEqual(['marginPct']);
  });

  it('acepta valores válidos', async () => {
    expect(
      await errorsOf({
        name: 'Taller',
        marginPct: 0.4,
        vatRate: 0.21,
        validityDays: 30,
        laborRatePerHour: 5000,
        minutesPerPiece: 6,
        minutesPerEdgeMeter: 1.5,
        minutesPerHardware: 5,
        email: 'a@b.com',
      }),
    ).toEqual([]);
  });
});
