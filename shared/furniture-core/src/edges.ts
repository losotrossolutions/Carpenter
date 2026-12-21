import { resolveConstruction } from './construction';
import type { PanelRole } from './geometry';
import { drawerPanelIds, frontPanelIds } from './fronts';
import {
  DEFAULT_EDGE_CONFIG,
  EDGE_SIDES,
  type EdgeConfig,
  type EdgeSide,
  type FurnitureCatalog,
  type FurnitureModule,
} from './types';

/**
 * Lados que llevan el tapacanto por defecto, según el rol de la pieza. L1 es el canto frontal.
 * La trasera no lleva canto (queda oculta).
 */
export const DEFAULT_EDGE_SIDES: Record<PanelRole, readonly EdgeSide[]> = {
  sideLeft: ['L1'],
  sideRight: ['L1'],
  top: ['L1'],
  bottom: ['L1'],
  divider: ['L1'],
  shelf: ['L1'],
  back: [],
  // Los frentes van enchapados en los cuatro lados: L1 abajo, L2 arriba, A1 izquierda, A2 derecha.
  door: ['L1', 'L2', 'A1', 'A2'],
  drawerFront: ['L1', 'L2', 'A1', 'A2'],
  // Caja del cajón: canto solo en el borde superior (L1); el fondo queda sin canto.
  drawerSide: ['L1'],
  drawerBox: ['L1'],
  drawerBottom: [],
  compartmentHit: [],
};

type PanelRef = { id: string; role: PanelRole };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Con el catálogo de tapacantos vacío no se puede validar: se conserva el id (igual que tableros). */
function isKnownEdgeId(catalog: Pick<FurnitureCatalog, 'edges'>, id: unknown): id is string {
  if (typeof id !== 'string' || id === '') return false;
  return catalog.edges.length === 0 || catalog.edges.some((e) => e.id === id);
}

/** True si el mueble tiene una pieza con ese id (sin contar los volúmenes de picking). */
function panelExists(mod: FurnitureModule, id: string): boolean {
  if (['panel-left', 'panel-right', 'panel-top', 'panel-bottom'].includes(id)) return true;
  if (id === 'panel-back') return resolveConstruction(mod).back.type !== 'none';
  const sep = /^separator-(\d+)$/.exec(id);
  if (sep) {
    const k = Number(sep[1]);
    return k >= 1 && k <= mod.compartments.length - 1;
  }
  const shelf = /^shelf-b(\d+)-(.+)$/.exec(id);
  if (shelf) {
    const b = Number(shelf[1]);
    const c = mod.compartments.find((x) => x.id === shelf[2]);
    return !!c && b >= 0 && b < c.sections.length - 1;
  }
  // Los ids de vano llevan guiones: se compara contra los ids que existen, sin parsear.
  if (id.startsWith('front-')) return frontPanelIds(mod).includes(id);
  if (id.startsWith('drawer-')) return drawerPanelIds(mod).includes(id);
  return false;
}

/**
 * Completa y depura la configuración de cantos: descarta ids de tapacanto inexistentes, piezas
 * que ya no existen, lados desconocidos y piezas sin lados. Idempotente; devuelve objetos nuevos.
 */
export function normalizeEdgeConfig(
  mod: FurnitureModule,
  cfg: unknown,
  catalog: Pick<FurnitureCatalog, 'edges'>,
): EdgeConfig {
  const raw = isRecord(cfg) ? cfg : {};
  const defaultEdgeBandingId = isKnownEdgeId(catalog, raw.defaultEdgeBandingId)
    ? raw.defaultEdgeBandingId
    : DEFAULT_EDGE_CONFIG.defaultEdgeBandingId;

  const overrides: EdgeConfig['overrides'] = {};
  for (const [panelId, sides] of Object.entries(isRecord(raw.overrides) ? raw.overrides : {})) {
    if (!isRecord(sides) || !panelExists(mod, panelId)) continue;
    const clean: Partial<Record<EdgeSide, string | null>> = {};
    for (const side of EDGE_SIDES) {
      if (!(side in sides)) continue;
      const v = sides[side];
      if (v === null || isKnownEdgeId(catalog, v)) clean[side] = v;
    }
    if (Object.keys(clean).length > 0) overrides[panelId] = clean;
  }
  return { defaultEdgeBandingId, overrides };
}

/** Tapacanto que hereda un lado: el del mueble si el lado es uno de los de su rol, si no null. */
export function inheritedEdge(cfg: EdgeConfig, role: PanelRole, side: EdgeSide): string | null {
  return DEFAULT_EDGE_SIDES[role].includes(side) ? cfg.defaultEdgeBandingId : null;
}

/**
 * Tapacanto efectivo de cada lado de una pieza: la excepción (null = sin canto) o, si no hay, el
 * heredado. Los ids que no están en el catálogo cuentan como sin canto.
 */
export function resolvePanelEdges(
  mod: FurnitureModule,
  panel: PanelRef,
  catalog: Pick<FurnitureCatalog, 'edges'>,
): Record<EdgeSide, string | null> {
  const cfg = mod.edgeConfig ?? DEFAULT_EDGE_CONFIG;
  const own = cfg.overrides[panel.id];
  const out = { L1: null, L2: null, A1: null, A2: null } as Record<EdgeSide, string | null>;
  for (const side of EDGE_SIDES) {
    const v = own && side in own ? own[side] ?? null : inheritedEdge(cfg, panel.role, side);
    out[side] = v !== null && catalog.edges.some((e) => e.id === v) ? v : null;
  }
  return out;
}

/**
 * Fija el tapacanto de un lado sin mutar. Si coincide con el heredado se quita la excepción;
 * las piezas sin excepciones desaparecen del mapa.
 */
export function setPanelEdge(
  cfg: EdgeConfig,
  panel: PanelRef,
  side: EdgeSide,
  edgeBandingId: string | null,
): EdgeConfig {
  const overrides: EdgeConfig['overrides'] = {};
  for (const [k, v] of Object.entries(cfg.overrides)) overrides[k] = { ...v };
  const own = overrides[panel.id] ?? {};
  if (edgeBandingId === inheritedEdge(cfg, panel.role, side)) delete own[side];
  else own[side] = edgeBandingId;
  if (Object.keys(own).length > 0) overrides[panel.id] = own;
  else delete overrides[panel.id];
  return { defaultEdgeBandingId: cfg.defaultEdgeBandingId, overrides };
}
