/**
 * Sistema de coordenadas (Three.js):
 * - Origen en el centro de la habitación.
 * - X = ancho, Y = altura (arriba), Z = fondo.
 * - El suelo está en Y = -roomHeight/2.
 */

export function moduleCenterY(roomHeight: number, moduleHeight: number): number {
  return -roomHeight / 2 + moduleHeight / 2;
}

/** Limita el centro del módulo para que la caja quede dentro del suelo de la habitación. */
export function clampModuleOnFloor(
  posX: number,
  posZ: number,
  roomWidth: number,
  roomDepth: number,
  moduleWidth: number,
  moduleDepth: number,
): { posX: number; posZ: number } {
  const maxX = Math.max(0, roomWidth / 2 - moduleWidth / 2);
  const maxZ = Math.max(0, roomDepth / 2 - moduleDepth / 2);
  return {
    posX: Math.min(maxX, Math.max(-maxX, posX)),
    posZ: Math.min(maxZ, Math.max(-maxZ, posZ)),
  };
}

export function colorForMaterialId(materialId: string): string {
  let h = 0;
  for (let i = 0; i < materialId.length; i++) {
    h = (h * 31 + materialId.charCodeAt(i)) >>> 0;
  }
  const hue = h % 360;
  return `hsl(${hue} 52% 52%)`;
}
