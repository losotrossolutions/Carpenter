/** Paso por defecto alineado con la rejilla de la escena (1 m). */
export const GRID_STEP = 1;

export function snapToGrid(value: number, step: number = GRID_STEP): number {
  return Math.round(value / step) * step;
}
