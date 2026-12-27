import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { PRODUCTION_LIMITS } from '@core/production';
import { ChangeStatusDto } from './change-status.dto';
import { CreatePaymentDto } from './create-payment.dto';
import { CreateProductionOrderDto } from './create-production-order.dto';
import { ProductionOrderQueryDto } from './production-order-query.dto';
import { UpdateProductionOrderDto } from './update-production-order.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

type Metatype = new () => object;

function body(metatype: Metatype, payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype });
}

async function rejects(metatype: Metatype, ...payloads: unknown[]) {
  for (const payload of payloads) {
    await expect(body(metatype, payload)).rejects.toBeInstanceOf(BadRequestException);
  }
}

const ID = '11111111-1111-4111-8111-111111111111';
const PAGO = { amount: 200_000, paidAt: '2026-12-27', method: 'transfer' };
const ALTA = { issuedQuoteId: ID, dueDate: '2027-01-15' };
const { note, payment } = PRODUCTION_LIMITS;

const FECHAS_MALAS = [
  '2027-02-30',
  '2027-13-01',
  '2027-01-15T00:00:00.000Z',
  '2027-1-5',
  '15/01/2027',
  '0000-01-01',
  '',
  20270115,
  null,
  undefined,
];

describe('CreateProductionOrderDto', () => {
  it('acepta lo obligatorio, y también nota y seña en sus bordes', async () => {
    await expect(body(CreateProductionOrderDto, ALTA)).resolves.toMatchObject(ALTA);
    for (const full of [
      { ...ALTA, note: null, deposit: null },
      { ...ALTA, dueDate: '2028-02-29', note: 'n'.repeat(note.max), deposit: PAGO },
    ]) {
      await expect(body(CreateProductionOrderDto, full)).resolves.toMatchObject(full);
    }
  });

  it('rechaza una fecha que no es un día real YYYY-MM-DD', async () => {
    await rejects(CreateProductionOrderDto, ...FECHAS_MALAS.map((dueDate) => ({ ...ALTA, dueDate })));
  });

  it('rechaza presupuesto inválido, nota larga, seña inválida y campos desconocidos', async () => {
    await rejects(
      CreateProductionOrderDto,
      { ...ALTA, issuedQuoteId: 'q1' },
      { dueDate: ALTA.dueDate },
      { ...ALTA, note: 'n'.repeat(note.max + 1) },
      { ...ALTA, deposit: {} },
      { ...ALTA, deposit: 'efectivo' },
      { ...ALTA, deposit: [PAGO] },
      { ...ALTA, deposit: { ...PAGO, method: 'cheque' } },
      { ...ALTA, deposit: { ...PAGO, orderId: ID } },
      { ...ALTA, total: 1 },
    );
  });
});

describe('CreatePaymentDto', () => {
  it('acepta cada medio y el importe en sus bordes', async () => {
    for (const patch of [
      { method: 'cash' },
      { method: 'transfer' },
      { method: 'card' },
      { method: 'other' },
      { amount: payment.min },
      { amount: payment.max },
      { note: 'n'.repeat(note.max) },
    ]) {
      await expect(body(CreatePaymentDto, { ...PAGO, ...patch })).resolves.toMatchObject(patch);
    }
  });

  it('rechaza medio, importe, fecha o nota inválidos', async () => {
    await rejects(
      CreatePaymentDto,
      ...[
        { method: 'cheque' },
        { method: null },
        { amount: 0 },
        { amount: -1 },
        { amount: payment.min / 2 },
        { amount: 10.001 },
        { amount: payment.max + 0.01 },
        { amount: 'mucho' },
        { amount: null },
        { paidAt: '2027-02-30' },
        { paidAt: '2027-01-15T10:00' },
        { note: 'n'.repeat(note.max + 1) },
      ].map((patch) => ({ ...PAGO, ...patch })),
    );
  });
});

describe('UpdateProductionOrderDto', () => {
  it('acepta un PATCH parcial y null solo en la nota', async () => {
    await expect(body(UpdateProductionOrderDto, {})).resolves.toBeDefined();
    for (const patch of [{ dueDate: '2027-01-20' }, { note: null }, { note: 'x' }]) {
      await expect(body(UpdateProductionOrderDto, patch)).resolves.toMatchObject(patch);
    }
  });

  it('rechaza null en la fecha, fechas y notas inválidas y otros campos', async () => {
    await rejects(
      UpdateProductionOrderDto,
      { dueDate: null },
      { dueDate: '2027-02-30' },
      { note: 'n'.repeat(note.max + 1) },
      { status: 'ready' },
      { issuedQuoteId: ID },
    );
  });
});

describe('ChangeStatusDto', () => {
  it('acepta una etapa con nota opcional y rechaza una desconocida', async () => {
    await expect(body(ChangeStatusDto, { status: 'cutting' })).resolves.toBeDefined();
    await expect(body(ChangeStatusDto, { status: 'ready', note: null })).resolves.toBeDefined();
    await rejects(
      ChangeStatusDto,
      {},
      { status: 'painting' },
      { status: null },
      { status: 'ready', note: 'n'.repeat(note.max + 1) },
    );
  });
});

describe('ProductionOrderQueryDto', () => {
  const query = (payload: unknown) =>
    pipe.transform(payload, { type: 'query', metatype: ProductionOrderQueryDto });

  it('separa las etapas por coma', async () => {
    expect(await query({})).toEqual({});
    expect((await query({ status: 'ready' })).status).toEqual(['ready']);
    expect((await query({ status: 'confirmed,cutting', projectId: ID })).status).toEqual([
      'confirmed',
      'cutting',
    ]);
    expect((await query({ status: ['confirmed', 'ready'] })).status).toEqual([
      'confirmed',
      'ready',
    ]);
  });

  it('rechaza una etapa o un proyecto inválidos', async () => {
    for (const payload of [
      { status: 'painting' },
      { status: 'ready,painting' },
      { status: '' },
      { projectId: 'p1' },
      { number: '1' },
    ]) {
      await expect(query(payload)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
