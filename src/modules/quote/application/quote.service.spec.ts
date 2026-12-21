import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { QuoteRepository } from '../domain/quote.repository';
import { QuoteService } from './quote.service';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const MAT = '33333333-3333-4333-8333-333333333333';

function furnitureRow() {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    projectId: PROJECT_ID,
    type: 'base_cabinet',
    name: null,
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    compartments: [
      { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.764 }] },
      { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.764 }] },
    ],
    materialConfig: {
      defaultMaterialId: MAT,
      overrides: { panels: {}, shelves: {}, compartments: {} },
    },
  };
}

function setup(projectExists = true) {
  const quoteRepository = {
    upsertByProjectId: jest
      .fn()
      .mockImplementation((projectId: string, total: Prisma.Decimal) =>
        Promise.resolve({ id: 'q1', projectId, totalPrice: total }),
      ),
  };
  const furnitureRepository = {
    findAllByProject: jest.fn().mockResolvedValue([furnitureRow()]),
  };
  const prisma = {
    project: {
      findUnique: jest.fn().mockResolvedValue(projectExists ? { id: PROJECT_ID } : null),
    },
    edgeBanding: { findMany: jest.fn().mockResolvedValue([]) },
    hardware: { findMany: jest.fn().mockResolvedValue([]) },
    material: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { id: MAT, name: 'Melamina', thickness: 0.018, price: new Prisma.Decimal('24000') },
        ]),
    },
  };
  const service = new QuoteService(
    quoteRepository as unknown as QuoteRepository,
    furnitureRepository as unknown as FurnitureRepository,
    prisma as unknown as PrismaService,
  );
  return { service, quoteRepository };
}

describe('QuoteService.calculateQuote', () => {
  it('responde 404 si el proyecto no existe', async () => {
    const { service } = setup(false);
    await expect(service.calculateQuote(PROJECT_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('hace upsert con el total y responde el presupuesto con líneas', async () => {
    const { service, quoteRepository } = setup();
    const result = await service.calculateQuote(PROJECT_ID);
    const [projectId, total] = quoteRepository.upsertByProjectId.mock.calls[0];
    expect(projectId).toBe(PROJECT_ID);
    expect((total as Prisma.Decimal).toFixed(2)).toBe('53172.58');
    expect(result.id).toBe('q1');
    expect(result.lines.length).toBeGreaterThan(0);
    expect(result.lines[0]).toEqual(
      expect.objectContaining({ furnitureId: expect.any(String), unitPrice: '24000.00' }),
    );
  });
});
