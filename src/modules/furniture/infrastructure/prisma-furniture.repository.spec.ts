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
    const [strings, ...values] = queryRaw.mock.calls[0] as [string[], ...unknown[]];
    const sql = strings.join('?');
    expect(sql).toContain(`"construction"->'drawers'->>'boxMaterialId'`);
    expect(sql).toContain(`"construction"#>>'{back,materialId}'`);
    expect(values).toContain('mat-1');
  });
});
