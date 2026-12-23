import { buildUsedBy, ProjectFurnitureRef, UsedByRef } from './used-by';

function item(
  id: string,
  projectId: string,
  type = 'base_cabinet',
  name: string | null = null,
): ProjectFurnitureRef {
  return { id, projectId, type, name };
}

function ref(furnitureId: string, projectId: string, projectName: string): UsedByRef {
  return { furnitureId, projectId, projectName };
}

describe('buildUsedBy', () => {
  it('nombra los muebles sin nombre con el de su plantilla, numerado como en el proyecto', () => {
    const furniture = [
      item('a', 'p1'),
      item('b', 'p1'),
      item('c', 'p1', 'drawer_unit'),
      item('d', 'p1', 'base_cabinet', 'Bajo mesada'),
      item('e', 'p2'),
    ];

    const usedBy = buildUsedBy(
      [ref('b', 'p1', 'Cocina'), ref('c', 'p1', 'Cocina'), ref('d', 'p1', 'Cocina')],
      furniture,
    );

    expect(usedBy).toEqual([
      { projectId: 'p1', projectName: 'Cocina', furnitureId: 'b', furnitureName: 'Mueble bajo 2' },
      { projectId: 'p1', projectName: 'Cocina', furnitureId: 'c', furnitureName: 'Cajonera' },
      { projectId: 'p1', projectName: 'Cocina', furnitureId: 'd', furnitureName: 'Bajo mesada' },
    ]);
  });

  it('ordena por nombre de proyecto y después por antigüedad del mueble', () => {
    // La lista de muebles llega ordenada por createdAt.
    const furniture = [item('z1', 'pz'), item('a1', 'pa'), item('z2', 'pz'), item('a2', 'pa')];

    const usedBy = buildUsedBy(
      [
        ref('z2', 'pz', 'Zaguán'),
        ref('a2', 'pa', 'Altillo'),
        ref('z1', 'pz', 'Zaguán'),
        ref('a1', 'pa', 'Altillo'),
      ],
      furniture,
    );

    expect(usedBy.map((u) => u.furnitureId)).toEqual(['a1', 'a2', 'z1', 'z2']);
  });

  it('devuelve como máximo 20', () => {
    const furniture = Array.from({ length: 25 }, (_, i) => item(`f${i}`, 'p1'));
    const refs = furniture.map((f) => ref(f.id, 'p1', 'Cocina'));

    const usedBy = buildUsedBy(refs, furniture);

    expect(usedBy).toHaveLength(20);
    expect(usedBy[19]).toMatchObject({ furnitureId: 'f19', furnitureName: 'Mueble bajo 20' });
  });
});
