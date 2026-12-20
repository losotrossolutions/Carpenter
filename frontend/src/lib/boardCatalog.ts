import type { BoardMaterialRef } from '@core/types';
import type { Material } from '@/services/types';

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
    color: m.color,
  }));
}

const catalogCache = new WeakMap<Material[], FurnitureBoardMaterial[]>();

/**
 * Selector del catálogo de tableros a partir de `materials`. Memoizado por el array para
 * devolver siempre la misma referencia (Zustand 5 entra en bucle si el selector crea una nueva).
 */
export function selectBoardCatalog(s: { materials: Material[] }): FurnitureBoardMaterial[] {
  let cached = catalogCache.get(s.materials);
  if (!cached) {
    cached = materialsToBoardCatalog(s.materials);
    catalogCache.set(s.materials, cached);
  }
  return cached;
}
