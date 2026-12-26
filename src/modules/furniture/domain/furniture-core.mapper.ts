import type { EdgeBanding, Furniture, Hardware, Material } from '@prisma/client';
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
  HardwareConfig,
  HardwareKind,
  HardwareRef,
  HardwareUnit,
} from '@core/types';
import { normalizeFurnitureModule } from '@core/structure';

/** Converts catalog rows into the engine's material references (price per m², one face). */
export function materialsToCatalog(materials: readonly Material[]): BoardMaterialRef[] {
  return materials.map((m) => ({
    id: m.id,
    name: m.name,
    thickness: m.thickness,
    pricePerM2: Number(m.price),
    boardLengthM: Math.max(m.boardWidth, m.boardHeight),
    boardWidthM: Math.min(m.boardWidth, m.boardHeight),
    hasGrain: m.hasGrain,
    color: m.color,
    supplierId: m.supplierId,
    supplierCode: m.supplierCode,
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
    supplierId: e.supplierId,
    supplierCode: e.supplierCode,
    rollLengthM: e.rollLengthM,
  }));
}

/** Converts hardware rows into the engine's hardware references (price per sale unit). */
export function hardwareToCatalog(hardware: readonly Hardware[]): HardwareRef[] {
  return hardware.map((h) => ({
    id: h.id,
    name: h.name,
    kind: h.kind as HardwareKind,
    price: Number(h.price),
    unit: h.unit as HardwareUnit,
    lengthM: h.lengthM,
    family: h.family,
    sideClearanceM: h.sideClearanceM,
    drilling: h.drilling as HardwareRef['drilling'],
    supplierId: h.supplierId,
    supplierCode: h.supplierCode,
    packQty: h.packQty,
  }));
}

/** Builds the engine catalog (boards, edge bandings and hardware) from the catalog rows. */
export function toFurnitureCatalog(
  materials: readonly Material[],
  edgeBandings: readonly EdgeBanding[],
  hardware: readonly Hardware[] = [],
): FurnitureCatalog {
  return {
    boards: materialsToCatalog(materials),
    edges: edgeBandingsToCatalog(edgeBandings),
    hardware: hardwareToCatalog(hardware),
  };
}

/**
 * Converts a Furniture row (Json columns) into an engine module, already normalized.
 * Rows stored before normalization existed are read as coherent too.
 */
export function furnitureToCoreModule(
  row: Furniture,
  catalog: FurnitureCatalog,
): FurnitureModule {
  const normalized = normalizeFurnitureModule(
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
      hardwareConfig: row.hardwareConfig as unknown as HardwareConfig,
    },
    catalog,
  );
  // La normalización no lleva el nombre: se agrega para rotular piezas (plan de corte).
  return { ...normalized, name: row.name };
}
