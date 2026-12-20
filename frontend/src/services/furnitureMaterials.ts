/**
 * Materiales de tablero / acabado para muebles paramétricos.
 * El catálogo real viene de la API (`store.materials`) y se registra con
 * {@link setFurnitureBoardCatalog} antes de mapear muebles.
 */

import type { Material } from '@/services/types';

export type FurnitureBoardMaterial = {
  id: string;
  name: string;
  /** Precio por m² (ARS). */
  pricePerM2: number;
  color: string;
  /** URL opcional de textura (no usada aún en 3D). */
  textureUrl?: string;
};

/** Aviso cuando la base no tiene materiales: sin ellos no se puede crear un mueble. */
export const NO_MATERIALS_MESSAGE =
  'No hay materiales cargados. Ejecutá npm run prisma:seed en el backend.';

let catalog: FurnitureBoardMaterial[] = [];

/** Convierte materiales de la API al formato de tablero. */
export function materialsToBoardCatalog(materials: Material[]): FurnitureBoardMaterial[] {
  return materials.map((m) => ({
    id: m.id,
    name: m.name,
    pricePerM2: Number(m.price),
    color: m.color,
  }));
}

/** Registra el catálogo cargado de la API (vacío = sin catálogo). */
export function setFurnitureBoardCatalog(materials: Material[]): void {
  catalog = materialsToBoardCatalog(materials);
}

export function getFurnitureBoardCatalog(): FurnitureBoardMaterial[] {
  return catalog;
}

/** Id del primer material del catálogo, o '' si no hay catálogo. */
export function getDefaultFurnitureBoardMaterialId(): string {
  return catalog[0]?.id ?? '';
}

export function getFurnitureBoardMaterial(id: string): FurnitureBoardMaterial | undefined {
  return catalog.find((m) => m.id === id);
}
