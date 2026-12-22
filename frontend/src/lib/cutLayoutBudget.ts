import { roundMoney } from '@core/cost';
import type { Material, ProjectCutLayoutGroup } from '@/services/types';

/**
 * Lo que el presupuesto cobra por las piezas del grupo: m² de corte de TODAS (colocadas y no
 * colocadas) × precio por m² del material, redondeado una sola vez. Es el valor para comparar con
 * el costo de placas enteras.
 */
export function budgetPiecesCost(
  group: Pick<ProjectCutLayoutGroup, 'materialId' | 'pieces'>,
  materials: readonly Material[],
): number | null {
  const material = materials.find((m) => m.id === group.materialId);
  if (!material) return null;
  let areaM2 = 0;
  for (const p of Object.values(group.pieces)) areaM2 += p.lengthM * p.widthM;
  return roundMoney(areaM2 * Number(material.price));
}

/** Milímetros enteros de una medida en metros, para rotular. */
export function mmText(m: number): string {
  return String(Math.round(m * 1_000));
}

/** "largo × ancho" en mm. */
export function sizeMmText(lengthM: number, widthM: number): string {
  return `${mmText(lengthM)} × ${mmText(widthM)}`;
}
