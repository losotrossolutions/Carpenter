/**
 * Materiales de tablero / acabado para muebles paramétricos (solo frontend).
 * Distinto de `Material` de la API de habitaciones.
 */

export type FurnitureBoardMaterial = {
  id: string;
  name: string;
  /** Precio por m² (€). */
  pricePerM2: number;
  color: string;
  /** URL opcional de textura (no usada aún en 3D). */
  textureUrl?: string;
};

export const FURNITURE_BOARD_MATERIALS: FurnitureBoardMaterial[] = [
  {
    id: 'melamine-white',
    name: 'Melamina blanca',
    pricePerM2: 38,
    color: '#f5f5f0',
  },
  {
    id: 'melamine-black',
    name: 'Melamina negra',
    pricePerM2: 42,
    color: '#1c1917',
  },
  {
    id: 'wood-oak',
    name: 'Roble',
    pricePerM2: 78,
    color: '#c4a574',
  },
  {
    id: 'wood-walnut',
    name: 'Nogal',
    pricePerM2: 95,
    color: '#5c4033',
  },
];

export const DEFAULT_FURNITURE_BOARD_MATERIAL_ID = FURNITURE_BOARD_MATERIALS[0].id;

export function getFurnitureBoardMaterial(id: string): FurnitureBoardMaterial | undefined {
  return FURNITURE_BOARD_MATERIALS.find((m) => m.id === id);
}
