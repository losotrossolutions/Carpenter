import { normalizeFurnitureModule } from './structure';
import { defaultFrontsForTemplate } from './templates';
import {
  DEFAULT_CONSTRUCTION,
  type FurnitureBuilderType,
  type FurnitureCatalog,
  type FurnitureCompartment,
  type FurnitureModule,
} from './types';

export const MADERERA = 'maderera-sur';
export const HERRAJES = 'herrajes-norte';
/** Proveedores por nombre («Herrajes Norte», «Maderera Sur»), como los arma la API. */
export const SUPPLIER_ORDER: readonly string[] = [HERRAJES, MADERERA];

/** Catálogo del proyecto de referencia de la spec 010. */
export const ORDER_CATALOG: FurnitureCatalog = {
  boards: [
    {
      id: 'hdf',
      name: 'Fibrofácil blanco 3 mm',
      thickness: 0.003,
      pricePerM2: 9_000,
      boardLengthM: 2.6,
      boardWidthM: 1.83,
      hasGrain: false,
      supplierId: MADERERA,
    },
    {
      id: 'mel',
      name: 'Melamina blanca',
      thickness: 0.018,
      pricePerM2: 24_000,
      boardLengthM: 2.75,
      boardWidthM: 1.83,
      hasGrain: false,
      supplierId: MADERERA,
    },
  ],
  edges: [
    {
      id: 'pvc2',
      name: 'PVC 2 mm blanco',
      thickness: 0.002,
      discount: true,
      pricePerMeter: 1_200,
      supplierId: MADERERA,
      rollLengthM: 50,
    },
  ],
  hardware: [
    {
      id: 'bisagra',
      name: 'Bisagra cazoleta 35 mm',
      kind: 'hinge',
      price: 1_800,
      unit: 'unit',
      lengthM: null,
      family: null,
      sideClearanceM: null,
      supplierId: HERRAJES,
      packQty: 10,
    },
    ...[300, 350, 400, 450, 500, 550].map((largo) => ({
      id: `corredera-${largo}`,
      name: `Corredera ${largo}`,
      kind: 'slide' as const,
      price: 9_500,
      unit: 'pair' as const,
      lengthM: largo / 1000,
      family: 'telescopica-45',
      sideClearanceM: 0.0125,
      supplierId: HERRAJES,
    })),
    {
      id: 'manija',
      name: 'Manija barral 128 mm',
      kind: 'handle',
      price: 2_500,
      unit: 'unit',
      lengthM: null,
      family: null,
      sideClearanceM: null,
    },
  ],
};

function mueble(
  id: string,
  type: FurnitureBuilderType,
  width: number,
  height: number,
  depth: number,
  vanos: number,
  catalog: FurnitureCatalog,
): FurnitureModule {
  const compartments: FurnitureCompartment[] = Array.from({ length: vanos }, (_, i) => ({
    id: `c${i + 1}`,
    width: width / vanos,
    sections: [{ id: `s${i + 1}`, height }],
  }));
  return normalizeFurnitureModule(
    {
      id,
      type,
      width,
      height,
      depth,
      thickness: 0.018,
      compartments,
      fronts: defaultFrontsForTemplate(type, compartments, height),
      hasBackPanel: true,
      construction: {
        ...DEFAULT_CONSTRUCTION,
        back: {
          type: 'grooved',
          thickness: 0.003,
          materialId: 'hdf',
          grooveDepth: 0.008,
          grooveOffset: 0.015,
        },
      },
      materialConfig: {
        defaultMaterialId: 'mel',
        overrides: { panels: {}, shelves: {}, compartments: {} },
      },
      edgeConfig: { defaultEdgeBandingId: 'pvc2', overrides: {} },
      posX: 0,
      posZ: 0,
      frameColor: '#8b7355',
    },
    catalog,
  );
}

/** Bajo, cajonera y columna del proyecto de referencia. */
export function referenceModules(catalog: FurnitureCatalog = ORDER_CATALOG): FurnitureModule[] {
  return [
    mueble('bajo', 'base_cabinet', 0.8, 0.8, 0.56, 2, catalog),
    mueble('cajonera', 'drawer_unit', 0.5, 0.72, 0.56, 1, catalog),
    mueble('columna', 'tall_cabinet', 0.6, 2, 0.6, 1, catalog),
  ];
}
