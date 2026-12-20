import type { FurnitureModule, FurnitureMaterialConfig } from '@/store/furnitureTypes';
import type { PanelRole, PanelSpec } from '@/lib/furnitureGeometry';
import {
  getDefaultFurnitureBoardMaterialId,
  getFurnitureBoardCatalog,
  getFurnitureBoardMaterial,
} from '@/services/furnitureMaterials';

export function defaultMaterialConfig(): FurnitureMaterialConfig {
  return {
    defaultMaterialId: getDefaultFurnitureBoardMaterialId(),
    overrides: {
      panels: {},
      shelves: {},
      compartments: {},
    },
  };
}

/** Limpia ids inexistentes y materialIds inválidos. */
export function normalizeMaterialConfig(
  mod: FurnitureModule,
  cfg: FurnitureMaterialConfig | undefined,
): FurnitureMaterialConfig {
  const base = cfg ?? defaultMaterialConfig();
  // Sin catálogo cargado no se puede validar: se conserva la config tal cual.
  if (getFurnitureBoardCatalog().length === 0) return base;
  const defId = getFurnitureBoardMaterial(base.defaultMaterialId)
    ? base.defaultMaterialId
    : getDefaultFurnitureBoardMaterialId();

  const n = mod.compartments.length;
  const maxSep = Math.max(0, n - 1);

  const panels: Record<string, string> = {};
  for (const [k, v] of Object.entries(base.overrides.panels)) {
    if (!getFurnitureBoardMaterial(v)) continue;
    const sep = /^separator-(\d+)$/.exec(k);
    if (sep) {
      const num = Number(sep[1]);
      if (num >= 1 && num <= maxSep) panels[k] = v;
    } else if (
      ['panel-left', 'panel-right', 'panel-top', 'panel-bottom', 'panel-back'].includes(k)
    ) {
      panels[k] = v;
    }
  }

  const shelfKeyValid = (k: string): boolean => {
    const m = /^shelf-b(\d+)-(.+)$/.exec(k);
    if (!m) return false;
    const b = Number(m[1]);
    const cid = m[2];
    const c = mod.compartments.find((x) => x.id === cid);
    return !!c && b >= 0 && b < c.sections.length - 1;
  };

  const shelves: Record<string, string> = {};
  for (const [k, v] of Object.entries(base.overrides.shelves)) {
    if (shelfKeyValid(k) && getFurnitureBoardMaterial(v)) shelves[k] = v;
  }

  const compartmentOverrideKeyValid = (k: string): boolean => {
    const m = /^(.+):s(\d+)$/.exec(k);
    if (m) {
      const cid = m[1];
      const si = Number(m[2]);
      const c = mod.compartments.find((x) => x.id === cid);
      return !!c && si >= 0 && si < c.sections.length;
    }
    return mod.compartments.some((c) => c.id === k);
  };

  const compartments: Record<string, string> = {};
  for (const [k, v] of Object.entries(base.overrides.compartments ?? {})) {
    if (compartmentOverrideKeyValid(k) && getFurnitureBoardMaterial(v)) compartments[k] = v;
  }

  return {
    defaultMaterialId: defId,
    overrides: { panels, shelves, compartments },
  };
}

/** Resuelve qué material de catálogo usa un panel renderizado. */
export function resolveBoardMaterialId(mod: FurnitureModule, panel: PanelSpec): string {
  const cfg = mod.materialConfig ?? defaultMaterialConfig();
  const def = cfg.defaultMaterialId || getDefaultFurnitureBoardMaterialId();

  if (panel.role === 'shelf') {
    if (cfg.overrides.shelves[panel.id]) return cfg.overrides.shelves[panel.id];
    return def;
  }

  if (panel.role === 'compartmentHit') {
    const m = /^comp-hit-s(\d+)-(.+)$/.exec(panel.id);
    if (m) {
      const si = Number(m[1]);
      const cid = m[2];
      const secKey = `${cid}:s${si}`;
      if (cfg.overrides.compartments?.[secKey]) return cfg.overrides.compartments[secKey];
      if (cfg.overrides.compartments?.[cid]) return cfg.overrides.compartments[cid];
      return def;
    }
    return def;
  }

  const panelKey = panel.id;
  if (cfg.overrides.panels[panelKey]) return cfg.overrides.panels[panelKey];
  return def;
}

/** Color hex para Three.js (MeshStandardMaterial). */
export function resolveBoardColorHex(mod: FurnitureModule, panel: PanelSpec): string {
  const id = resolveBoardMaterialId(mod, panel);
  const mat = getFurnitureBoardMaterial(id);
  if (mat?.color) return mat.color;
  return tintForRole(panel.role, mod.frameColor);
}

/** Tinte por rol cuando no hay material (fallback). */
export function tintForRole(role: PanelRole, frameColor: string): string {
  const sideTint = '#5c534c';
  const topTint = '#7d7368';
  const backTint = '#4a4540';
  const shelfTint = '#6b635b';
  switch (role) {
    case 'sideLeft':
    case 'sideRight':
      return sideTint;
    case 'top':
    case 'bottom':
      return topTint;
    case 'back':
      return backTint;
    case 'shelf':
      return shelfTint;
    case 'divider':
      return '#454039';
    case 'compartmentHit':
      return '#ffffff';
    default:
      return frameColor;
  }
}
