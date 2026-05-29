import { buildFurniturePanels, type PanelSpec } from '@/lib/furnitureGeometry';
import type { FurnitureModule } from '@/store/furnitureTypes';
import { getFurnitureBoardMaterial } from '@/services/furnitureMaterials';
import { resolveBoardMaterialId } from '@/lib/furnitureMaterialResolve';

/** Área de las dos caras principales de un tablero fino: 2 × (las dos mayores dimensiones). */
export function boardDoubleFaceAreaM2(size: [number, number, number]): number {
  const s = [...size].sort((x, y) => x - y);
  return 2 * s[1] * s[2];
}

export type CostLine = {
  id: string;
  label: string;
  areaM2: number;
  materialId: string;
  materialName: string;
  cost: number;
  kind: 'panel' | 'shelf';
};

export type FurnitureCostResult = {
  lines: CostLine[];
  panelsSubtotal: number;
  shelvesSubtotal: number;
  total: number;
};

/**
 * Presupuesto simplificado: suma (área m² × precio/m²) por pieza.
 * No incluye volúmenes de picking (`compartmentHit`).
 */
export function calculateFurnitureCost(mod: FurnitureModule): FurnitureCostResult {
  const panels = buildFurniturePanels(mod);
  const lines: CostLine[] = [];

  for (const p of panels) {
    if (p.role === 'compartmentHit') continue;

    const areaM2 = boardDoubleFaceAreaM2(p.size);
    const materialId = resolveBoardMaterialId(mod, p);
    const mat = getFurnitureBoardMaterial(materialId);
    const price = mat?.pricePerM2 ?? 0;
    const cost = areaM2 * price;

    const label = humanLabelForPanel(p);
    const kind: 'panel' | 'shelf' = p.role === 'shelf' ? 'shelf' : 'panel';

    lines.push({
      id: p.id,
      label,
      areaM2,
      materialId,
      materialName: mat?.name ?? '—',
      cost,
      kind,
    });
  }

  const panelsSubtotal = lines.filter((l) => l.kind === 'panel').reduce((s, l) => s + l.cost, 0);
  const shelvesSubtotal = lines.filter((l) => l.kind === 'shelf').reduce((s, l) => s + l.cost, 0);
  const total = panelsSubtotal + shelvesSubtotal;

  return { lines, panelsSubtotal, shelvesSubtotal, total };
}

function humanLabelForPanel(p: PanelSpec): string {
  switch (p.role) {
    case 'sideLeft':
      return 'Lateral I';
    case 'sideRight':
      return 'Lateral D';
    case 'top':
      return 'Tapa';
    case 'bottom':
      return 'Base';
    case 'back':
      return 'Fondo';
    case 'divider': {
      const m = /^separator-(\d+)$/.exec(p.id);
      return m ? `Tabique ${m[1]}` : p.id;
    }
    case 'shelf':
      return 'Balda';
    default:
      return p.id;
  }
}
