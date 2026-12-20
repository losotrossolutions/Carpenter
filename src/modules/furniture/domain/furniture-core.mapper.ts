import type { Furniture, Material } from '@prisma/client';
import type {
  BoardMaterialRef,
  FurnitureBuilderType,
  FurnitureCompartment,
  FurnitureConstruction,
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

/**
 * Converts a Furniture row (Json columns) into an engine module, already normalized.
 * Rows stored before normalization existed are read as coherent too.
 */
export function furnitureToCoreModule(
  row: Furniture,
  catalog: readonly BoardMaterialRef[],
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
    },
    catalog,
  );
}
