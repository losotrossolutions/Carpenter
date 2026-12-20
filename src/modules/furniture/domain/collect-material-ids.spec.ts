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
