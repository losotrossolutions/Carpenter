import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { PrismaFurnitureRepository } from './prisma-furniture.repository';

describe('PrismaFurnitureRepository.countReferencingMaterial', () => {
  it('cuenta también los muebles que usan el material en las cajas de cajón', async () => {
    const queryRaw = jest.fn().mockResolvedValue([{ count: 2 }]);
    const repository = new PrismaFurnitureRepository({
      $queryRaw: queryRaw,
    } as unknown as PrismaService);

    const count = await repository.countReferencingMaterial('mat-1');

    expect(count).toBe(2);
    const query = queryRaw.mock.calls[0][0] as Prisma.Sql;
    expect(query.sql).toContain(`"construction"->'drawers'->>'boxMaterialId'`);
    expect(query.sql).toContain(`"construction"#>>'{back,materialId}'`);
    expect(query.values).toContain('mat-1');
  });
});

describe('PrismaFurnitureRepository.findReferencingMaterial', () => {
  it('usa el mismo filtro que el conteo y nombra los muebles según su proyecto', async () => {
    const queryRaw = jest
      .fn()
      .mockResolvedValue([{ furnitureId: 'f2', projectId: 'p1', projectName: 'Cocina' }]);
    const findMany = jest.fn().mockResolvedValue([
      { id: 'f1', projectId: 'p1', type: 'base_cabinet', name: null },
      { id: 'f2', projectId: 'p1', type: 'base_cabinet', name: null },
    ]);
    const repository = new PrismaFurnitureRepository({
      $queryRaw: queryRaw,
      furniture: { findMany },
    } as unknown as PrismaService);

    const usedBy = await repository.findReferencingMaterial('mat-1');

    expect(usedBy).toEqual([
      { projectId: 'p1', projectName: 'Cocina', furnitureId: 'f2', furnitureName: 'Mueble bajo 2' },
    ]);
    const query = queryRaw.mock.calls[0][0] as Prisma.Sql;
    expect(query.sql).toContain(`JOIN "Project"`);
    expect(query.sql).toContain(`"construction"->'drawers'->>'boxMaterialId'`);
    expect(query.values).toContain('mat-1');
    // El límite se aplica en la consulta, no después de cargar todo.
    expect(query.sql).toContain(`ORDER BY p."name", p."id", f."createdAt"`);
    expect(query.sql).toContain('LIMIT');
    expect(query.values).toContain(20);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { projectId: { in: ['p1'] } },
        orderBy: { createdAt: 'asc' },
      }),
    );
  });
});
