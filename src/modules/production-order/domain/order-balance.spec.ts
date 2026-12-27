import { Prisma } from '@prisma/client';
import { fitsBalance, formatAmount, orderBalance, paidTotal } from './order-balance';

const d = (value: string) => new Prisma.Decimal(value);

describe('saldo de la orden', () => {
  const total = d('500000');

  it('con la seña de 200000 quedan 300000.00 por cobrar', () => {
    const payments = [d('200000')];

    expect(formatAmount(paidTotal(payments))).toBe('200000.00');
    expect(formatAmount(orderBalance(total, payments))).toBe('300000.00');
  });

  it('sin pagos se debe el total', () => {
    expect(formatAmount(paidTotal([]))).toBe('0.00');
    expect(formatAmount(orderBalance(total, []))).toBe('500000.00');
  });

  it('un pago de 300000,01 deja el saldo negativo y no entra', () => {
    expect(fitsBalance(total, [d('200000')], d('300000.01'))).toBe(false);
  });

  it('un pago de 300000,00 entra y deja el saldo en 0.00', () => {
    const payments = [d('200000')];

    expect(fitsBalance(total, payments, d('300000.00'))).toBe(true);
    expect(formatAmount(orderBalance(total, [...payments, d('300000.00')]))).toBe('0.00');
  });

  it('suma los centavos sin errores de redondeo', () => {
    const payments = [d('0.10'), d('0.20')];

    expect(formatAmount(paidTotal(payments))).toBe('0.30');
    expect(fitsBalance(d('0.30'), [d('0.10')], d('0.20'))).toBe(true);
  });

  it('compara el importe redondeado al centavo, como se guarda', () => {
    expect(fitsBalance(total, [d('200000')], d('300000.004'))).toBe(true);
    expect(fitsBalance(total, [d('200000')], d('300000.005'))).toBe(false);
  });
});
