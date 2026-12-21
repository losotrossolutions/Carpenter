import { collectMaterialIds, MaterialConfigRefs } from './collect-material-ids';

const DEFAULT_ID = 'mat-default';

function buildConfig(overrides: Partial<MaterialConfigRefs['overrides']> = {}): MaterialConfigRefs {
  return {
    defaultMaterialId: DEFAULT_ID,
    overrides: { panels: {}, shelves: {}, compartments: {}, ...overrides },
  };
}

describe('collectMaterialIds', () => {
  it('con overrides vacíos devuelve solo el material por defecto', () => {
    expect(collectMaterialIds(buildConfig())).toEqual(new Set([DEFAULT_ID]));
  });

  it('incluye un id de cada tipo de override', () => {
    const ids = collectMaterialIds(
      buildConfig({
        panels: { 'panel-left': 'mat-panel' },
        shelves: { 'shelf-b1-c1': 'mat-shelf' },
        compartments: { c1: 'mat-comp' },
      }),
    );
    expect(ids).toEqual(new Set([DEFAULT_ID, 'mat-panel', 'mat-shelf', 'mat-comp']));
  });

  it('incluye el material de frentes y los overrides de frentes', () => {
    const ids = collectMaterialIds({
      ...buildConfig({ fronts: { 'front-c1-z0': 'mat-front-piece' } }),
      frontsMaterialId: 'mat-fronts',
    });
    expect(ids).toEqual(new Set([DEFAULT_ID, 'mat-front-piece', 'mat-fronts']));
  });

  it('acepta una config sin datos de frentes (clientes viejos)', () => {
    expect(collectMaterialIds(buildConfig()).size).toBe(1);
  });

  it('incluye el material de la trasera y el de las cajas de cajón', () => {
    const ids = collectMaterialIds(buildConfig(), {
      back: { materialId: 'mat-back' },
      drawers: { boxMaterialId: 'mat-box' },
    });
    expect(ids).toEqual(new Set([DEFAULT_ID, 'mat-back', 'mat-box']));
  });

  it('ignora una construcción sin materiales propios', () => {
    expect(collectMaterialIds(buildConfig(), { back: {}, drawers: {} }).size).toBe(1);
  });

  it('no repite ids', () => {
    const ids = collectMaterialIds(
      buildConfig({
        panels: { a: DEFAULT_ID, b: 'mat-x' },
        shelves: { c: 'mat-x' },
        compartments: { d: 'mat-x' },
      }),
    );
    expect(ids.size).toBe(2);
    expect(ids).toEqual(new Set([DEFAULT_ID, 'mat-x']));
  });
});
