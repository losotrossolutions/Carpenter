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
  hardware: [
    {
      id: 'bisagra',
      name: 'Bisagra cazoleta 35 mm',
      kind: 'hinge',
      price: 900,
      unit: 'unit',
      lengthM: null,
      family: null,
      sideClearanceM: null,
    },
    // Telescópicas 45 de 300 a 550 mm (spec 008).
    ...[300, 350, 400, 450, 500, 550].map((largo) => ({
      id: `corredera-${largo}`,
      name: `Corredera telescópica 45 ${largo} mm`,
      kind: 'slide' as const,
      price: 5_000,
      unit: 'pair' as const,
      lengthM: largo / 1000,
      family: 'telescopica-45',
      sideClearanceM: 0.0125,
    })),
  ],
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

/** Mueble A (spec 008): el bajo de referencia con una balda en el medio del vano izquierdo. */
export function muebleA(id = 'mueble-a'): FurnitureModule {
  const base = bajo(id);
  return normalizeFurnitureModule(
    {
      ...base,
      compartments: base.compartments.map((c) =>
        c.id === 'c1'
          ? {
              ...c,
              sections: [
                { id: 's1a', height: 0.382 },
                { id: 's1b', height: 0.382 },
              ],
            }
          : c,
      ),
    },
    CATALOG,
  );
}

/** El bajo de referencia con una balda en el vano derecho: su tabique se perfora en la cara 2. */
export function baldaDerecha(id = 'balda-derecha'): FurnitureModule {
  const base = bajo(id);
  return normalizeFurnitureModule(
    {
      ...base,
      compartments: base.compartments.map((c) =>
        c.id === 'c2'
          ? {
              ...c,
              sections: [
                { id: 's2a', height: 0.382 },
                { id: 's2b', height: 0.382 },
              ],
            }
          : c,
      ),
    },
    CATALOG,
  );
}

/** Mueble B (spec 008): cajonera 0,50 × 0,72 × 0,56 con los 3 cajones de la plantilla. */
export function muebleB(id = 'mueble-b'): FurnitureModule {
  const compartments = [{ id: 'c1', width: 0.5, sections: [{ id: 's1', height: 0.72 }] }];
  return normalizeFurnitureModule(
    {
      ...bajo(id),
      type: 'drawer_unit',
      width: 0.5,
      height: 0.72,
      depth: 0.56,
      compartments,
      fronts: defaultFrontsForTemplate('drawer_unit', compartments, 0.72),
    },
    CATALOG,
  );
}
