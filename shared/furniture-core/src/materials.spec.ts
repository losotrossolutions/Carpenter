import { buildCutList } from './cutList';
import { calculateFurnitureCost } from './cost';
import { buildFurniturePanels } from './geometry';
import {
  defaultMaterialConfig,
  isBodyBoard,
  normalizeMaterialConfig,
  resolveBoardMaterialId,
} from './materials';
import { DEFAULT_CONSTRUCTION } from './types';
import type { BoardMaterialRef, FurnitureCatalog, FurnitureModule } from './types';

const HDF: BoardMaterialRef = { id: 'hdf', name: 'Fibrofácil', thickness: 0.003, pricePerM2: 6_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false };
const MEL: BoardMaterialRef = { id: 'mel', name: 'Melamina', thickness: 0.018, pricePerM2: 24_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false };
const OTRO: BoardMaterialRef = { id: 'otro', name: 'Roble', thickness: 0.018, pricePerM2: 40_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false };
const catalogDe = (...boards: BoardMaterialRef[]): FurnitureCatalog => ({ boards, edges: [], hardware: [] });
const CATALOG = catalogDe(HDF, MEL, OTRO);

function mueble(over: Partial<FurnitureModule> = {}): FurnitureModule {
  return {
    id: 'm1',
    type: 'base_cabinet',
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    compartments: [
      { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.764 }] },
      { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.764 }] },
    ],
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    ...over,
  };
}

const idDeFondo = (mod: FurnitureModule, catalog: FurnitureCatalog): string =>
  resolveBoardMaterialId(mod, buildFurniturePanels(mod).find((p) => p.role === 'back')!, catalog);

describe('material por defecto', () => {
  it('un tablero fino no es de cuerpo', () => {
    expect(isBodyBoard(HDF)).toBe(false);
    expect(isBodyBoard(MEL)).toBe(true);
  });

  it('elige la melamina aunque el fibrofácil vaya primero en el catálogo', () => {
    expect(defaultMaterialConfig(CATALOG).defaultMaterialId).toBe('mel');
  });

  it('si solo hay tableros finos usa el primero; sin catálogo, vacío', () => {
    expect(defaultMaterialConfig(catalogDe(HDF)).defaultMaterialId).toBe('hdf');
    expect(defaultMaterialConfig(catalogDe()).defaultMaterialId).toBe('');
  });
});

describe('material de la trasera', () => {
  it('resuelve al tablero del espesor de la trasera', () => {
    const mod = mueble();
    mod.materialConfig = defaultMaterialConfig(CATALOG);
    expect(idDeFondo(mod, CATALOG)).toBe('hdf');
    const piezas = buildCutList(mod, CATALOG);
    expect(piezas.find((p) => p.role === 'back')?.materialId).toBe('hdf');
    expect(piezas.find((p) => p.role === 'sideLeft')?.materialId).toBe('mel');
  });

  it('un back.materialId explícito gana', () => {
    const mod = mueble({
      construction: { ...DEFAULT_CONSTRUCTION, back: { ...DEFAULT_CONSTRUCTION.back, materialId: 'otro' } },
    });
    mod.materialConfig = defaultMaterialConfig(CATALOG);
    expect(idDeFondo(mod, CATALOG)).toBe('otro');
  });

  it('sin material de ese espesor usa el material por defecto del mueble', () => {
    const mod = mueble();
    mod.materialConfig = defaultMaterialConfig(catalogDe(MEL, OTRO));
    expect(idDeFondo(mod, catalogDe(MEL, OTRO))).toBe('mel');
  });

  it('acepta una diferencia de espesor menor a 0,5 mm y no una mayor', () => {
    const casi: BoardMaterialRef = { ...HDF, id: 'casi', thickness: 0.0034 };
    const lejos: BoardMaterialRef = { ...HDF, id: 'lejos', thickness: 0.0036 };
    const mod = mueble();
    mod.materialConfig = defaultMaterialConfig(catalogDe(MEL, lejos));
    expect(idDeFondo(mod, catalogDe(MEL, lejos))).toBe('mel');
    mod.materialConfig = defaultMaterialConfig(catalogDe(MEL, casi));
    expect(idDeFondo(mod, catalogDe(MEL, casi))).toBe('casi');
  });

  it('panel-back ya no es una clave válida de overrides.panels', () => {
    const mod = mueble();
    const cfg = normalizeMaterialConfig(
      mod,
      {
        defaultMaterialId: 'mel',
        overrides: { panels: { 'panel-back': 'otro', 'panel-left': 'otro' }, shelves: {}, compartments: {} },
      },
      CATALOG,
    );
    expect(cfg.overrides.panels).toEqual({ 'panel-left': 'otro' });
  });

  it('el costo usa el precio del fibrofácil para la trasera', () => {
    const mod = mueble();
    mod.materialConfig = defaultMaterialConfig(CATALOG);
    const { lines, total } = calculateFurnitureCost(mod, CATALOG);
    const fondo = lines.find((l) => 'panelId' in l && l.panelId === 'panel-back')!;
    if (fondo.kind !== 'board') throw new Error('se esperaba una línea de tablero');
    expect(fondo.unitPricePerM2).toBe(6_000);
    expect(fondo.cost).toBeCloseTo(0.48 * 6_000, 6);
    expect(total).toBeCloseTo(1.735524 * 24_000 + 0.48 * 6_000, 6);
  });
});
