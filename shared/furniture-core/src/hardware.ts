import { interiorDepth } from './construction';
import { hingeCount } from './fronts';
import { buildFurniturePanels } from './geometry';
import { normalizeHardwareConfig, slideForDepth } from './hardwareCatalog';
import type {
  FurnitureCatalog,
  FurnitureModule,
  HardwareKind,
  HardwareRef,
  HardwareUnit,
} from './types';

export {
  DEFAULT_SLIDE_SIDE_CLEARANCE_M,
  normalizeHardwareConfig,
  slideFamilies,
  slideForDepth,
} from './hardwareCatalog';

/** Ancho (m) del frente de un cajón desde el cual lleva dos manijas. */
export const WIDE_DRAWER_FRONT_M = 0.6;

/** Línea de la lista de herrajes: cuántos hay que comprar de uno. */
export type HardwareItem = {
  hardwareId: string;
  name: string;
  kind: HardwareKind;
  qty: number;
  unit: HardwareUnit;
};

const KIND_ORDER: Record<HardwareKind, number> = { hinge: 0, slide: 1, handle: 2 };

/** Limpia el ruido de coma flotante: medidas a 0,1 mm, como en el despiece. */
function roundM(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

function sortItems(items: HardwareItem[]): HardwareItem[] {
  return items.sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      a.name.localeCompare(b.name, 'es') ||
      (a.hardwareId < b.hardwareId ? -1 : a.hardwareId > b.hardwareId ? 1 : 0),
  );
}

function addItem(map: Map<string, HardwareItem>, ref: HardwareRef, qty: number): void {
  if (qty <= 0) return;
  const cur = map.get(ref.id);
  if (cur) cur.qty += qty;
  else map.set(ref.id, { hardwareId: ref.id, name: ref.name, kind: ref.kind, qty, unit: ref.unit });
}

/**
 * Herrajes que necesita el mueble: bisagras según `hingeCount` del alto de cada hoja de puerta;
 * un par de correderas por cajón con caja (del largo elegido); una manija por hoja y por cajón
 * (dos si el frente del cajón mide más de 0,60 m). Una entrada `null` de la configuración no
 * suma nada. Orden: bisagras, correderas, manijas y luego nombre.
 */
export function hardwareList(mod: FurnitureModule, catalog: FurnitureCatalog): HardwareItem[] {
  const cfg = normalizeHardwareConfig(mod.hardwareConfig, catalog);
  const hinge = cfg.hingeId ? catalog.hardware.find((h) => h.id === cfg.hingeId) : undefined;
  const handle = cfg.handleId ? catalog.hardware.find((h) => h.id === cfg.handleId) : undefined;
  const slide = cfg.slideFamily
    ? slideForDepth(catalog, cfg.slideFamily, interiorDepth(mod))
    : null;

  const map = new Map<string, HardwareItem>();
  for (const p of buildFurniturePanels(mod, catalog)) {
    if (p.role === 'door') {
      if (hinge) addItem(map, hinge, hingeCount(roundM(p.size[1])));
      if (handle) addItem(map, handle, 1);
    } else if (p.role === 'drawerFront') {
      if (handle) addItem(map, handle, roundM(p.size[0]) > WIDE_DRAWER_FRONT_M + 1e-9 ? 2 : 1);
    } else if (p.role === 'drawerBottom' && slide) {
      // Una caja = un fondo = un par de correderas.
      addItem(map, slide, 1);
    }
  }
  return sortItems([...map.values()]);
}

/** Suma las cantidades de varias listas por herraje, con el mismo orden que `hardwareList`. */
export function mergeHardwareLists(lists: readonly HardwareItem[][]): HardwareItem[] {
  const merged = new Map<string, HardwareItem>();
  for (const list of lists) {
    for (const item of list) {
      const cur = merged.get(item.hardwareId);
      if (cur) cur.qty += item.qty;
      else merged.set(item.hardwareId, { ...item });
    }
  }
  return sortItems([...merged.values()]);
}
