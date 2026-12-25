import { normalizeFurnitureModule } from './structure';
import { defaultFrontsForTemplate } from './templates';
import { DEFAULT_CONSTRUCTION, type FurnitureCatalog, type FurnitureModule } from './types';

/** Catálogo de referencia de la spec 007. */
export const CATALOG: FurnitureCatalog = {
  boards: [
    {
      id: 'hdf',
      name: 'Fibrofácil blanco 3 mm',
      thickness: 0.003,
      pricePerM2: 9_000,
      boardLengthM: 2.6,
      boardWidthM: 1.83,
      hasGrain: false,
    },
    {
      id: 'mel',
      name: 'Melamina blanca',
      thickness: 0.018,
      pricePerM2: 24_000,
      boardLengthM: 2.75,
      boardWidthM: 1.83,
      hasGrain: false,
    },
  ],
  edges: [{ id: 'pvc2', name: 'PVC 2 mm', thickness: 0.002, discount: true, pricePerMeter: 1_000 }],
  hardware: [],
};

/** Bajo de referencia (spec 007): 0,60 × 0,80 × 0,50, trasera en ranura y PVC 2 mm. */
export function bajo(id = 'bajo'): FurnitureModule {
  const compartments = [
    { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.8 }] },
    { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.8 }] },
  ];
  return normalizeFurnitureModule(
    {
      id,
      type: 'base_cabinet',
      width: 0.6,
      height: 0.8,
      depth: 0.5,
      thickness: 0.018,
      compartments,
      fronts: defaultFrontsForTemplate('base_cabinet', compartments, 0.8),
      hasBackPanel: true,
      construction: {
        ...DEFAULT_CONSTRUCTION,
        back: { type: 'grooved', thickness: 0.003, grooveDepth: 0.008, grooveOffset: 0.015 },
      },
      edgeConfig: { defaultEdgeBandingId: 'pvc2', overrides: {} },
      posX: 0,
      posZ: 0,
      frameColor: '#8b7355',
    },
    CATALOG,
  );
}
