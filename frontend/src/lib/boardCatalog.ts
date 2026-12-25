import type {
  BoardMaterialRef,
  EdgeBandingRef,
  FurnitureCatalog,
  HardwareKind,
  HardwareRef,
  HardwareUnit,
} from '@core/types';
import type { EdgeBanding, Hardware, Material } from '@/services/types';

/** Material de tablero del catálogo de la API, con el color de acabado para la UI. */
export type FurnitureBoardMaterial = BoardMaterialRef & { color: string };

/** Aviso cuando la base no tiene materiales: sin ellos no se puede crear un mueble. */
export const NO_MATERIALS_MESSAGE =
  'No hay materiales cargados. Ejecutá npm run prisma:seed en el backend.';

/** Convierte materiales de la API al formato de tablero. */
export function materialsToBoardCatalog(materials: Material[]): FurnitureBoardMaterial[] {
  return materials.map((m) => ({
    id: m.id,
    name: m.name,
    thickness: m.thickness,
    pricePerM2: Number(m.price),
    boardLengthM: Math.max(m.boardWidth, m.boardHeight),
    boardWidthM: Math.min(m.boardWidth, m.boardHeight),
    hasGrain: m.hasGrain ?? false,
    color: m.color,
  }));
}

/** Tapacanto del catálogo de la API, con el color para la UI. */
export type FurnitureEdgeBanding = EdgeBandingRef & { color: string };

/** Catálogo del motor con el color de acabado de tableros y tapacantos. */
export type FurnitureUiCatalog = {
  boards: readonly FurnitureBoardMaterial[];
  edges: readonly FurnitureEdgeBanding[];
  hardware: readonly HardwareRef[];
};

/** Convierte herrajes de la API al formato del motor. */
export function hardwareToCatalog(hardware: Hardware[]): HardwareRef[] {
  return hardware.map((h) => ({
    id: h.id,
    name: h.name,
    kind: h.kind as HardwareKind,
    price: Number(h.price),
    unit: h.unit as HardwareUnit,
    lengthM: h.lengthM,
    family: h.family,
    sideClearanceM: h.sideClearanceM,
    drilling: h.drilling,
  }));
}

/** Convierte tapacantos de la API al formato del motor. */
export function edgeBandingsToCatalog(edgeBandings: EdgeBanding[]): FurnitureEdgeBanding[] {
  return edgeBandings.map((e) => ({
    id: e.id,
    name: e.name,
    thickness: e.thickness,
    discount: e.discount,
    pricePerMeter: Number(e.pricePerMeter),
    color: e.color,
  }));
}

// Memoización por los TRES arrays (WeakMap anidado): la misma terna devuelve la misma referencia.
const catalogCache = new WeakMap<
  Material[],
  WeakMap<EdgeBanding[], WeakMap<Hardware[], FurnitureUiCatalog>>
>();

/**
 * Selector del catálogo del motor (`{ boards, edges, hardware }`) a partir de `materials`,
 * `edgeBandings` y `hardware`. Memoizado por los tres arrays para devolver siempre la misma
 * referencia (Zustand 5 entra en bucle si el selector crea una nueva).
 */
export function selectFurnitureCatalog(s: {
  materials: Material[];
  edgeBandings: EdgeBanding[];
  hardware: Hardware[];
}): FurnitureUiCatalog {
  let byEdges = catalogCache.get(s.materials);
  if (!byEdges) {
    byEdges = new WeakMap();
    catalogCache.set(s.materials, byEdges);
  }
  let byHardware = byEdges.get(s.edgeBandings);
  if (!byHardware) {
    byHardware = new WeakMap();
    byEdges.set(s.edgeBandings, byHardware);
  }
  let cached = byHardware.get(s.hardware);
  if (!cached) {
    cached = {
      boards: materialsToBoardCatalog(s.materials),
      edges: edgeBandingsToCatalog(s.edgeBandings),
      hardware: hardwareToCatalog(s.hardware),
    };
    byHardware.set(s.hardware, cached);
  }
  return cached;
}

/** Tipo del catálogo del motor, por si un llamador solo necesita `FurnitureCatalog`. */
export type { FurnitureCatalog };
