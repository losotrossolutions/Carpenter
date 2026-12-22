import { buildCutList } from './cutList';
import { normalizeFronts } from './fronts';
import { normalizeFurnitureModule, makeEqualCompartments } from './structure';
import { defaultFrontsForTemplate, getFurnitureTemplate } from './templates';
import type { BoardMaterialRef, FurnitureCatalog, FurnitureModule } from './types';

const BOARDS: BoardMaterialRef[] = [
  { id: 'mat-a', name: 'Melamina blanca', thickness: 0.018, pricePerM2: 10_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
];
const CATALOG: FurnitureCatalog = { boards: BOARDS, edges: [], hardware: [] };

/** Mueble armado como lo haría el alta desde la plantilla. */
function desdePlantilla(type: Parameters<typeof getFurnitureTemplate>[0]): FurnitureModule {
  const t = getFurnitureTemplate(type);
  const compartments = makeEqualCompartments(t.defaultWidth, t.defaultCompartmentCount);
  return normalizeFurnitureModule(
    {
      id: 'm1',
      type,
      width: t.defaultWidth,
      height: t.defaultHeight,
      depth: t.defaultDepth,
      thickness: t.defaultThickness,
      compartments,
      hasBackPanel: t.defaultHasBackPanel,
      posX: 0,
      posZ: 0,
      frameColor: t.frameColor,
      fronts: defaultFrontsForTemplate(type, compartments, t.defaultHeight),
      materialConfig: {
        defaultMaterialId: 'mat-a',
        overrides: { panels: {}, shelves: {}, compartments: {}, fronts: {} },
      },
    },
    CATALOG,
  );
}

describe('defaultFrontsForTemplate', () => {
  it('mueble bajo: una puerta por vano, bisagra izquierda en el primero y derecha en el resto', () => {
    const mod = desdePlantilla('base_cabinet');
    const [c1, c2] = mod.compartments;
    expect(mod.fronts?.[c1.id]).toHaveLength(1);
    expect(mod.fronts?.[c1.id][0]).toMatchObject({ kind: 'door', hinge: 'left', height: 0.8 });
    expect(mod.fronts?.[c2.id][0]).toMatchObject({ kind: 'door', hinge: 'right', height: 0.8 });
  });

  it('mueble alto de pared: igual que el bajo', () => {
    const mod = desdePlantilla('wall_cabinet');
    expect(mod.compartments).toHaveLength(2);
    const hinges = mod.compartments.map((c) => mod.fronts?.[c.id][0].hinge);
    expect(hinges).toEqual(['left', 'right']);
    expect(mod.fronts?.[mod.compartments[0].id][0].height).toBe(0.6);
  });

  it('columna: una puerta a todo el alto por vano', () => {
    const mod = desdePlantilla('tall_cabinet');
    expect(mod.compartments).toHaveLength(3);
    const hinges = mod.compartments.map((c) => mod.fronts?.[c.id][0].hinge);
    expect(hinges).toEqual(['left', 'right', 'right']);
    for (const c of mod.compartments) expect(mod.fronts?.[c.id][0].height).toBe(2);
  });

  it('cajonera: 1 vano con 3 cajones de igual alto y frentes de 0,497 × 0,237', () => {
    const t = getFurnitureTemplate('drawer_unit');
    expect(t.defaultCompartmentCount).toBe(1);
    const mod = desdePlantilla('drawer_unit');
    expect(mod.compartments).toHaveLength(1);
    const zonas = mod.fronts?.[mod.compartments[0].id] ?? [];
    expect(zonas.map((z) => z.kind)).toEqual(['drawer', 'drawer', 'drawer']);
    expect(zonas.map((z) => z.height)).toEqual([0.24, 0.24, 0.24]);
    const frentes = buildCutList(mod, CATALOG).filter((p) => p.role === 'drawerFront');
    expect(frentes).toHaveLength(3);
    for (const f of frentes) {
      expect(f.finishedLengthM).toBe(0.497);
      expect(f.finishedWidthM).toBe(0.237);
    }
  });

  it('las alturas ya suman el alto y la normalización no las cambia', () => {
    for (const type of ['base_cabinet', 'wall_cabinet', 'tall_cabinet', 'drawer_unit'] as const) {
      const t = getFurnitureTemplate(type);
      const compartments = makeEqualCompartments(t.defaultWidth, t.defaultCompartmentCount);
      const crudo = defaultFrontsForTemplate(type, compartments, t.defaultHeight);
      expect(normalizeFronts({ compartments, height: t.defaultHeight }, crudo)).toEqual(crudo);
    }
  });

  it('con un alto que no se divide en tres deja el resto en el último cajón', () => {
    const compartments = makeEqualCompartments(0.5, 1);
    const zonas = defaultFrontsForTemplate('drawer_unit', compartments, 0.8)[compartments[0].id];
    expect(zonas.map((z) => z.height)).toEqual([0.2667, 0.2667, 0.8 - 2 * 0.2667]);
  });
});
