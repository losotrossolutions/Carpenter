import type {
  BoardMaterialRef,
  FurnitureCatalog,
  FurnitureModule,
  FurnitureMaterialConfig,
} from './types';
import type { PanelRole, PanelSpec } from './geometry';
import { resolveConstruction } from './construction';
import { frontPanelIds } from './fronts';

/** Espesor mínimo (m) para considerar un tablero apto para el cuerpo del mueble. */
export const MIN_BODY_BOARD_THICKNESS_M = 0.01;

/**
 * True si el tablero sirve para el cuerpo (laterales, tapas, baldas). El catálogo se ordena por
 * nombre y un «Fibrofácil» de 3 mm queda antes que «Melamina»: no debe ser el material por defecto.
 */
export function isBodyBoard(m: Pick<BoardMaterialRef, 'thickness'>): boolean {
  return m.thickness >= MIN_BODY_BOARD_THICKNESS_M;
}

/** Material por defecto: el primer tablero de cuerpo, si no el primero del catálogo, o ''. */
function defaultMaterialId(catalog: readonly BoardMaterialRef[]): string {
  return (catalog.find(isBodyBoard) ?? catalog[0])?.id ?? '';
}

function hasMaterial(catalog: readonly BoardMaterialRef[], id: string): boolean {
  return catalog.some((m) => m.id === id);
}

export function defaultMaterialConfig(
  catalog: Pick<FurnitureCatalog, 'boards'>,
): FurnitureMaterialConfig {
  return {
    defaultMaterialId: defaultMaterialId(catalog.boards),
    overrides: {
      panels: {},
      shelves: {},
      compartments: {},
      fronts: {},
    },
  };
}

/** Limpia ids inexistentes y materialIds inválidos. */
export function normalizeMaterialConfig(
  mod: FurnitureModule,
  cfg: FurnitureMaterialConfig | undefined,
  fullCatalog: Pick<FurnitureCatalog, 'boards'>,
): FurnitureMaterialConfig {
  const catalog = fullCatalog.boards;
  const base = cfg ?? defaultMaterialConfig(fullCatalog);
  // Sin catálogo cargado no se puede validar: se conserva la config tal cual.
  if (catalog.length === 0) {
    return { ...base, overrides: { ...base.overrides, fronts: base.overrides.fronts ?? {} } };
  }
  const defId = hasMaterial(catalog, base.defaultMaterialId)
    ? base.defaultMaterialId
    : defaultMaterialId(catalog);

  const n = mod.compartments.length;
  const maxSep = Math.max(0, n - 1);

  const panels: Record<string, string> = {};
  for (const [k, v] of Object.entries(base.overrides.panels)) {
    if (!hasMaterial(catalog, v)) continue;
    const sep = /^separator-(\d+)$/.exec(k);
    if (sep) {
      const num = Number(sep[1]);
      if (num >= 1 && num <= maxSep) panels[k] = v;
    } else if (['panel-left', 'panel-right', 'panel-top', 'panel-bottom'].includes(k)) {
      // 'panel-back' ya no es válido: su material vive en construction.back.materialId.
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
    if (shelfKeyValid(k) && hasMaterial(catalog, v)) shelves[k] = v;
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
    if (compartmentOverrideKeyValid(k) && hasMaterial(catalog, v)) compartments[k] = v;
  }

  const validFronts = new Set(frontPanelIds(mod));
  const fronts: Record<string, string> = {};
  for (const [k, v] of Object.entries(base.overrides.fronts ?? {})) {
    if (validFronts.has(k) && hasMaterial(catalog, v)) fronts[k] = v;
  }

  const result: FurnitureMaterialConfig = {
    defaultMaterialId: defId,
    overrides: { panels, shelves, compartments, fronts },
  };
  if (base.frontsMaterialId && hasMaterial(catalog, base.frontsMaterialId)) {
    result.frontsMaterialId = base.frontsMaterialId;
  }
  return result;
}

/** Resuelve qué material de catálogo usa un panel renderizado. */
export function resolveBoardMaterialId(
  mod: FurnitureModule,
  panel: Pick<PanelSpec, 'id' | 'role'>,
  fullCatalog: Pick<FurnitureCatalog, 'boards'>,
): string {
  const catalog = fullCatalog.boards;
  const cfg = mod.materialConfig ?? defaultMaterialConfig(fullCatalog);
  const def = cfg.defaultMaterialId || defaultMaterialId(catalog);

  if (panel.role === 'shelf') {
    if (cfg.overrides.shelves[panel.id]) return cfg.overrides.shelves[panel.id];
    return def;
  }

  if (panel.role === 'door' || panel.role === 'drawerFront') {
    return cfg.overrides.fronts?.[panel.id] || cfg.frontsMaterialId || def;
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

  if (panel.role === 'drawerSide' || panel.role === 'drawerBox') {
    // La caja usa su propio material si existe en el catálogo (o no hay catálogo para validar).
    const boxId = resolveConstruction(mod).drawers.boxMaterialId;
    return boxId && (catalog.length === 0 || hasMaterial(catalog, boxId)) ? boxId : def;
  }

  if (panel.role === 'back' || panel.role === 'drawerBottom') {
    const { back } = resolveConstruction(mod);
    if (back.materialId) return back.materialId;
    const match = catalog.find((m) => Math.abs(m.thickness - back.thickness) < 5e-4 + 1e-9);
    return match?.id ?? def;
  }

  const panelKey = panel.id;
  if (cfg.overrides.panels[panelKey]) return cfg.overrides.panels[panelKey];
  return def;
}

/** Color hex para Three.js (MeshStandardMaterial). */
export function resolveBoardColorHex(
  mod: FurnitureModule,
  panel: PanelSpec,
  catalog: { boards: readonly (BoardMaterialRef & { color?: string })[] },
): string {
  const id = resolveBoardMaterialId(mod, panel, catalog);
  const mat = catalog.boards.find((m) => m.id === id);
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
