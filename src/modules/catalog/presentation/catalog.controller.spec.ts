import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import type { CatalogService } from '../application/catalog.service';
import { CatalogController } from './catalog.controller';

function setup() {
  const service = { createAdjustment: jest.fn().mockResolvedValue({ changes: [] }) };
  const response = { status: jest.fn() };
  const controller = new CatalogController(service as unknown as CatalogService);
  return { controller, response };
}

const DTO = { percent: 10, roundTo: 10, targets: { materials: 'all' as const } };

describe('CatalogController: estado del ajuste', () => {
  it('con dryRun responde 200', async () => {
    const { controller, response } = setup();

    await controller.createAdjustment({ ...DTO, dryRun: true }, response as unknown as Response);

    expect(response.status).toHaveBeenCalledWith(HttpStatus.OK);
  });

  it('sin dryRun deja el 201 de un POST', async () => {
    const { controller, response } = setup();

    await controller.createAdjustment(DTO, response as unknown as Response);

    expect(response.status).not.toHaveBeenCalled();
  });
});

describe('CatalogController: últimos cambios de precio', () => {
  it('GET price-changes/latest delega en el servicio', async () => {
    const changes = [{ id: 'c1' }];
    const service = { findLatestPriceChanges: jest.fn().mockResolvedValue(changes) };
    const controller = new CatalogController(service as unknown as CatalogService);

    await expect(controller.findLatestPriceChanges()).resolves.toBe(changes);

    expect(Reflect.getMetadata('path', CatalogController.prototype.findLatestPriceChanges)).toBe(
      'price-changes/latest',
    );
    expect(service.findLatestPriceChanges).toHaveBeenCalledTimes(1);
  });
});
