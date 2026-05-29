import { Prisma } from '@prisma/client';
import {
  computeModuleLineTotal,
  computeProjectTotalFromModules,
  computeVolume,
  sumDecimals,
} from './pricing.engine';

describe('pricing.engine', () => {
  describe('computeVolume', () => {
    it('multiplica ancho × alto × fondo', () => {
      expect(computeVolume(2, 3, 4).toString()).toBe('24');
    });
  });

  describe('computeModuleLineTotal', () => {
    it('precio módulo = volumen × precio unitario del material', () => {
      const line = computeModuleLineTotal({
        width: 1,
        height: 2,
        depth: 3,
        materialUnitPrice: new Prisma.Decimal('10'),
      });
      expect(line.toString()).toBe('60');
    });
  });

  describe('computeProjectTotalFromModules', () => {
    it('suma todos los módulos del proyecto', () => {
      const priceA = new Prisma.Decimal('5');
      const priceB = new Prisma.Decimal('2');
      const total = computeProjectTotalFromModules([
        { width: 1, height: 1, depth: 1, materialUnitPrice: priceA },
        { width: 2, height: 1, depth: 1, materialUnitPrice: priceB },
      ]);
      expect(total.toString()).toBe('9');
    });

    it('proyecto sin módulos devuelve 0', () => {
      expect(computeProjectTotalFromModules([]).toString()).toBe('0');
    });
  });

  describe('sumDecimals', () => {
    it('suma decimales', () => {
      const s = sumDecimals([new Prisma.Decimal('1.5'), new Prisma.Decimal('2.5')]);
      expect(s.toString()).toBe('4');
    });
  });
});
