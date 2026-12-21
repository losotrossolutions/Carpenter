import type { EdgeBanding, Furniture, Material } from '@prisma/client';
import type {
  BoardMaterialRef,
  EdgeBandingRef,
  EdgeConfig,
  FurnitureCatalog,
  FurnitureBuilderType,
  FurnitureCompartment,
  FurnitureConstruction,
  FurnitureFronts,
  FurnitureMaterialConfig,
  FurnitureModule,
} from '@core/types';
import { normalizeFurnitureModule } from '@core/structure';

/** Converts catalog rows into the engine's material references (price per m², one face). */
export function materialsToCatalog(materials: readonly Material[]): BoardMaterialRef[] {
  return materials.map((m) => ({
    id: m.id,
    name: m.name,
    thickness: m.thickness,
    pricePerM2: Number(m.price),
  }));
}

/** Converts catalog rows into the engine's edge banding references (price per metre). */
export function edgeBandingsToCatalog(edgeBandings: readonly EdgeBanding[]): EdgeBandingRef[] {
  return edgeBandings.map((e) => ({
    id: e.id,
    name: e.name,
    thickness: e.thickness,
    discount: e.discount,
    pricePerMeter: Number(e.pricePerMeter),
  }));
}

/** Builds the engine catalog (boards and edge bandings) from the catalog rows. */
export function toFurnitureCatalog(
  materials: readonly Material[],
  edgeBandings: readonly EdgeBanding[],
): FurnitureCatalog {
  return { boards: materialsToCatalog(materials), edges: edgeBandingsToCatalog(edgeBandings) };
}

/**
 * Converts a Furniture row (Json columns) into an engine module, already normalized.
 * Rows stored before normalization existed are read as coherent too.
 */
export function furnitureToCoreModule(
  row: Furniture,
  catalog: FurnitureCatalog,
): FurnitureModule {
  return normalizeFurnitureModule(
    {
      id: row.id,
      type: row.type as FurnitureBuilderType,
      width: row.width,
      height: row.height,
      depth: row.depth,
      thickness: row.thickness,
      hasBackPanel: row.hasBackPanel,
      posX: row.posX,
      posZ: row.posZ,
      frameColor: row.frameColor,
      compartments: row.compartments as unknown as FurnitureCompartment[],
      materialConfig: row.materialConfig as unknown as FurnitureMaterialConfig,
      construction: row.construction as unknown as FurnitureConstruction,
      edgeConfig: row.edgeConfig as unknown as EdgeConfig,
      fronts: row.fronts as unknown as FurnitureFronts,
    },
    catalog,
  );
}
