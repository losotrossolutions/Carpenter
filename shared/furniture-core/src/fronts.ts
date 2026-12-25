import { interiorDepth, resolveConstruction } from './construction';
import { normalizeHardwareConfig, slideForDepth } from './hardwareCatalog';
import { MIN_HINGE_DOOR_HEIGHT_M } from './machining';
import { boundaryFloorY, innerVerticalShelfBounds, newId } from './structure';
import type {
  DoorHinge,
  FrontKind,
  FrontZone,
  FurnitureCatalog,
  FurnitureFronts,
  FurnitureModule,
} from './types';

/** Alto mínimo de una zona de frente (m). */
export const MIN_FRONT_ZONE_HEIGHT_M = 0.06;

/** Ancho máximo (m) de una puerta simple antes de sugerir puerta doble. */
export const MAX_SINGLE_DOOR_WIDTH_M = 0.6;

const FRONT_KINDS: readonly FrontKind[] = ['open', 'door', 'drawer'];
const DOOR_HINGES: readonly DoorHinge[] = ['left', 'right', 'double'];

/** Unidades de 0,1 mm: las alturas de zona se guardan en múltiplos de 1e-4 m (salvo la última). */
const UNIT = 1e4;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function roundM(n: number): number {
  return Math.round(n * UNIT) / UNIT;
}

/**
 * Bisagras por puerta (o por hoja) según el alto del frente (m): hasta 0,90 → 2; hasta 1,60 → 3;
 * hasta 2,20 → 4; más → 5.
 */
export function hingeCount(heightM: number): number {
  const eps = 1e-9;
  if (heightM <= 0.9 + eps) return 2;
  if (heightM <= 1.6 + eps) return 3;
  if (heightM <= 2.2 + eps) return 4;
  return 5;
}

/** Id de la pieza de un frente: `front-{cid}-z{n}` y, en puerta doble, `-l` / `-r`. */
export function frontPanelId(compartmentId: string, zoneIndex: number, leaf?: 'l' | 'r'): string {
  return `front-${compartmentId}-z${zoneIndex}${leaf ? `-${leaf}` : ''}`;
}

/**
 * Lado de las bisagras de una puerta según su id de pieza: la hoja `-l` a la izquierda, la `-r` a
 * la derecha y la puerta simple el de su zona.
 */
export function doorHingeSide(
  mod: Pick<FurnitureModule, 'compartments' | 'fronts'>,
  panelId: string,
): 'left' | 'right' {
  if (panelId.endsWith('-r')) return 'right';
  if (panelId.endsWith('-l')) return 'left';
  for (const c of mod.compartments) {
    const zones = mod.fronts?.[c.id] ?? [];
    const n = zones.findIndex((_, i) => frontPanelId(c.id, i) === panelId);
    if (n >= 0) return zones[n].hinge === 'right' ? 'right' : 'left';
  }
  return 'left';
}

/** Piezas de la caja de un cajón: lateral izquierdo y derecho, frente interior, contrafrente y fondo. */
export type DrawerBoxPart = 'side-l' | 'side-r' | 'front' | 'back' | 'bottom';

export const DRAWER_BOX_PARTS: readonly DrawerBoxPart[] = [
  'side-l',
  'side-r',
  'front',
  'back',
  'bottom',
];

/** Id de una pieza de la caja del cajón de la zona `n`: `drawer-{cid}-z{n}-{parte}`. */
export function drawerPanelId(compartmentId: string, zoneIndex: number, part: DrawerBoxPart): string {
  return `drawer-${compartmentId}-z${zoneIndex}-${part}`;
}

/** Ids de las piezas de caja de todas las zonas de cajón (existan o no las correderas). */
export function drawerPanelIds(mod: Pick<FurnitureModule, 'compartments' | 'fronts'>): string[] {
  const ids: string[] = [];
  for (const c of mod.compartments) {
    (mod.fronts?.[c.id] ?? []).forEach((z, n) => {
      if (z.kind === 'drawer') for (const p of DRAWER_BOX_PARTS) ids.push(drawerPanelId(c.id, n, p));
    });
  }
  return ids;
}

/** Ids de las piezas de frente que existen (zonas abiertas no generan pieza). */
export function frontPanelIds(mod: Pick<FurnitureModule, 'compartments' | 'fronts'>): string[] {
  const ids: string[] = [];
  for (const c of mod.compartments) {
    (mod.fronts?.[c.id] ?? []).forEach((z, n) => {
      if (z.kind === 'open') return;
      if (z.kind === 'door' && z.hinge === 'double') {
        ids.push(frontPanelId(c.id, n, 'l'), frontPanelId(c.id, n, 'r'));
      } else {
        ids.push(frontPanelId(c.id, n));
      }
    });
  }
  return ids;
}

/**
 * Ajusta las alturas para que sumen `totalM` con un mínimo por zona. Si ya cumplen (a 1e-9) se
 * devuelven tal cual; si no, reescala en proporción, redondea a 0,1 mm y deja el resto del
 * redondeo en la última zona. Se asume que `n × mínimo` cabe en el total.
 */
function fitHeights(heights: number[], totalM: number): number[] {
  const min = MIN_FRONT_ZONE_HEIGHT_M;
  const sum = heights.reduce((a, h) => a + h, 0);
  if (heights.every((h) => h >= min - 1e-9) && Math.abs(sum - totalM) < 1e-9) return heights;

  const minU = Math.round(min * UNIT);
  const totalU = Math.floor(totalM * UNIT + 1e-6);
  const clamped = heights.map((h) => Math.max(min, h));
  const clampedSum = clamped.reduce((a, h) => a + h, 0);
  const units = clamped.map((h) =>
    Math.max(minU, Math.round(((h * totalM) / clampedSum) * UNIT)),
  );
  let diff = totalU - units.reduce((a, u) => a + u, 0);
  if (diff > 0) {
    units[units.length - 1] += diff;
  } else {
    for (let i = units.length - 1; i >= 0 && diff < 0; i--) {
      const take = Math.min(units[i] - minU, -diff);
      units[i] -= take;
      diff += take;
    }
  }
  const out = units.map((u) => u / UNIT);
  // La fracción de 0,1 mm que no entra en unidades enteras va a la última zona.
  const rest = totalM - out.reduce((a, h) => a + h, 0);
  if (Math.abs(rest) > 1e-12) out[out.length - 1] += rest;
  return out;
}

/**
 * Depura los frentes: descarta vanos inexistentes y datos inválidos, completa ids, tipo y
 * bisagra, y ajusta las alturas para que sumen el alto del mueble (mínimo 0,06 m por zona; si
 * no caben, se quitan zonas desde arriba). Un vano sin zonas se quita. Idempotente.
 */
export function normalizeFronts(
  mod: Pick<FurnitureModule, 'compartments' | 'height'>,
  raw: unknown,
): FurnitureFronts {
  const H = mod.height;
  const out: FurnitureFronts = {};
  if (!isRecord(raw)) return out;
  // Cuántas zonas caben con el alto mínimo; las que sobran (las de arriba) se descartan.
  const maxZones = Math.floor(
    Math.floor(H * UNIT + 1e-6) / Math.round(MIN_FRONT_ZONE_HEIGHT_M * UNIT),
  );

  for (const c of mod.compartments) {
    const list = raw[c.id];
    if (!Array.isArray(list)) continue;
    const used = new Set<string>();
    const zones: FrontZone[] = [];
    for (const item of list) {
      if (!isRecord(item) || zones.length >= maxZones) continue;
      let id = typeof item.id === 'string' && item.id !== '' ? item.id : newId();
      if (used.has(id)) id = newId();
      used.add(id);
      const kind = FRONT_KINDS.includes(item.kind as FrontKind) ? (item.kind as FrontKind) : 'open';
      const height =
        typeof item.height === 'number' && Number.isFinite(item.height) && item.height > 0
          ? item.height
          : 1;
      const zone: FrontZone = { id, height, kind };
      if (kind === 'door') {
        zone.hinge = DOOR_HINGES.includes(item.hinge as DoorHinge)
          ? (item.hinge as DoorHinge)
          : 'left';
      }
      zones.push(zone);
    }
    if (zones.length === 0) continue;
    const heights = fitHeights(
      zones.map((z) => z.height),
      H,
    );
    out[c.id] = zones.map((z, i) => ({ ...z, height: heights[i] }));
  }
  return out;
}

/** Zonas del vano (copia), o [] si no tiene. */
function zonesOf(mod: Pick<FurnitureModule, 'fronts'>, cid: string): FrontZone[] {
  return (mod.fronts?.[cid] ?? []).map((z) => ({ ...z }));
}

/** Copia de los frentes del mueble con las zonas del vano reemplazadas, ya normalizada. */
function withZones(
  mod: Pick<FurnitureModule, 'compartments' | 'height' | 'fronts'>,
  cid: string,
  zones: FrontZone[],
): FurnitureFronts {
  const next: FurnitureFronts = {};
  for (const [k, v] of Object.entries(mod.fronts ?? {})) next[k] = v.map((z) => ({ ...z }));
  if (zones.length === 0) delete next[cid];
  else next[cid] = zones;
  return normalizeFronts(mod, next);
}

type FrontsMod = Pick<FurnitureModule, 'compartments' | 'height' | 'fronts'>;

/** Agrega una zona: un vano sin zonas recibe una puerta a todo el alto; si no, parte la más alta. */
export function addFrontZone(mod: FrontsMod, cid: string): FurnitureFronts {
  if (!mod.compartments.some((c) => c.id === cid)) return withZones(mod, cid, zonesOf(mod, cid));
  const zones = zonesOf(mod, cid);
  if (zones.length === 0) {
    return withZones(mod, cid, [{ id: newId(), height: mod.height, kind: 'door', hinge: 'left' }]);
  }
  let tallest = 0;
  zones.forEach((z, i) => {
    if (z.height > zones[tallest].height + 1e-9) tallest = i;
  });
  const z = zones[tallest];
  if (z.height < 2 * MIN_FRONT_ZONE_HEIGHT_M - 1e-9) return withZones(mod, cid, zones);
  const lower = roundM(z.height / 2);
  const upper: FrontZone = { ...z, id: newId(), height: z.height - lower };
  zones.splice(tallest, 1, { ...z, height: lower }, upper);
  return withZones(mod, cid, zones);
}

/** Quita una zona; su alto pasa a la vecina de abajo (o a la de arriba si era la primera). */
export function removeFrontZone(mod: FrontsMod, cid: string, index: number): FurnitureFronts {
  const zones = zonesOf(mod, cid);
  if (index < 0 || index >= zones.length) return withZones(mod, cid, zones);
  const [gone] = zones.splice(index, 1);
  if (zones.length > 0) {
    const target = index > 0 ? index - 1 : 0;
    zones[target] = { ...zones[target], height: zones[target].height + gone.height };
  }
  return withZones(mod, cid, zones);
}

/**
 * Fija el alto de una zona; la diferencia sale de la zona de arriba (o de la de abajo si es la
 * última), sin bajar nunca del mínimo.
 */
export function setFrontZoneHeight(
  mod: FrontsMod,
  cid: string,
  index: number,
  heightM: number,
): FurnitureFronts {
  const zones = zonesOf(mod, cid);
  if (index < 0 || index >= zones.length || zones.length < 2 || !Number.isFinite(heightM)) {
    return withZones(mod, cid, zones);
  }
  const other = index < zones.length - 1 ? index + 1 : index - 1;
  const pair = zones[index].height + zones[other].height;
  const want = Math.min(pair - MIN_FRONT_ZONE_HEIGHT_M, Math.max(MIN_FRONT_ZONE_HEIGHT_M, heightM));
  const h = roundM(want);
  zones[index] = { ...zones[index], height: h };
  zones[other] = { ...zones[other], height: pair - h };
  return withZones(mod, cid, zones);
}

/** Cambia el tipo de una zona (la bisagra solo se conserva en puertas). */
export function setFrontZoneKind(
  mod: FrontsMod,
  cid: string,
  index: number,
  kind: FrontKind,
): FurnitureFronts {
  const zones = zonesOf(mod, cid);
  if (index >= 0 && index < zones.length) zones[index] = { ...zones[index], kind };
  return withZones(mod, cid, zones);
}

/** Cambia el lado de las bisagras de una puerta; en otros tipos no tiene efecto. */
export function setFrontZoneHinge(
  mod: FrontsMod,
  cid: string,
  index: number,
  hinge: DoorHinge,
): FurnitureFronts {
  const zones = zonesOf(mod, cid);
  if (index >= 0 && index < zones.length && zones[index].kind === 'door') {
    zones[index] = { ...zones[index], hinge };
  }
  return withZones(mod, cid, zones);
}

/** Reparte el alto del mueble en partes iguales entre las zonas del vano. */
export function equalizeFrontZones(mod: FrontsMod, cid: string): FurnitureFronts {
  const zones = zonesOf(mod, cid);
  const n = zones.length;
  if (n === 0) return withZones(mod, cid, zones);
  const each = roundM(mod.height / n);
  let used = 0;
  const next = zones.map((z, i) => {
    const h = i < n - 1 ? each : mod.height - used;
    used += h;
    return { ...z, height: h };
  });
  return withZones(mod, cid, next);
}

/** Rango Y de la zona medido desde el suelo del mueble (m). */
export function frontZoneFloorRange(
  mod: Pick<FurnitureModule, 'fronts'>,
  cid: string,
  index: number,
): { y0: number; y1: number } {
  const zones = mod.fronts?.[cid] ?? [];
  let y0 = 0;
  for (let i = 0; i < index && i < zones.length; i++) y0 += zones[i].height;
  return { y0, y1: y0 + (zones[index]?.height ?? 0) };
}

/** Índices de junta de las baldas del vano que caen estrictamente dentro de la zona. */
export function shelvesInsideFrontZone(
  mod: Pick<FurnitureModule, 'compartments' | 'fronts' | 'height'>,
  cid: string,
  index: number,
): number[] {
  const c = mod.compartments.find((x) => x.id === cid);
  if (!c) return [];
  const { y0, y1 } = frontZoneFloorRange(mod, cid, index);
  const { yMin } = innerVerticalShelfBounds(mod as FurnitureModule);
  const found: number[] = [];
  for (let b = 0; b < c.sections.length - 1; b++) {
    const y = boundaryFloorY(c.sections, b, yMin);
    if (y > y0 + 1e-9 && y < y1 - 1e-9) found.push(b);
  }
  return found;
}

/** Aviso del motor sobre el mueble (no impide guardar ni presupuestar). */
export type FurnitureWarning = {
  code: 'wide-door' | 'short-door' | 'shelves-in-drawer' | 'no-slide' | 'no-slide-family';
  message: string;
  /** Pieza a la que se refiere, si aplica. */
  panelId?: string;
  compartmentId?: string;
};

/**
 * Avisos del mueble: puertas simples de más de 0,60 m de ancho, puertas tan bajas que no llevan
 * bisagras y baldas dentro de zonas de cajones. Con el catálogo, también los cajones sin corredera
 * que entre o sin familia de correderas elegida (no se arma la caja); sin catálogo esos dos avisos
 * se omiten.
 */
export function furnitureWarnings(
  mod: FurnitureModule,
  catalog?: Pick<FurnitureCatalog, 'hardware'>,
): FurnitureWarning[] {
  const warnings: FurnitureWarning[] = [];
  const { gap } = resolveConstruction(mod).fronts;
  mod.compartments.forEach((c, ci) => {
    const zones = mod.fronts?.[c.id] ?? [];
    zones.forEach((z, n) => {
      if (z.kind !== 'door') return;
      if (roundM(z.height - gap) < MIN_HINGE_DOOR_HEIGHT_M - 1e-9) {
        warnings.push({
          code: 'short-door',
          message: `La puerta mide menos de ${Math.round(MIN_HINGE_DOOR_HEIGHT_M * 1000)} mm de alto: no lleva bisagras.`,
          panelId: frontPanelId(c.id, n, z.hinge === 'double' ? 'l' : undefined),
          compartmentId: c.id,
        });
      }
      if (z.hinge === 'double') return;
      const widthM = roundM(c.width - gap);
      if (widthM > MAX_SINGLE_DOOR_WIDTH_M + 1e-9) {
        warnings.push({
          code: 'wide-door',
          message: `La puerta del vano ${ci + 1} mide ${Math.round(widthM * 1000)} mm de ancho: conviene una puerta doble.`,
          panelId: frontPanelId(c.id, n),
          compartmentId: c.id,
        });
      }
    });
    const hasShelvesInDrawer = zones.some(
      (z, n) => z.kind === 'drawer' && shelvesInsideFrontZone(mod, c.id, n).length > 0,
    );
    if (hasShelvesInDrawer) {
      warnings.push({
        code: 'shelves-in-drawer',
        message: `El vano ${ci + 1} tiene baldas dentro de la zona de cajones.`,
        compartmentId: c.id,
      });
    }
  });
  if (catalog) {
    const firstDrawer = mod.compartments.find((c) =>
      (mod.fronts?.[c.id] ?? []).some((z) => z.kind === 'drawer'),
    );
    if (firstDrawer) {
      const { slideFamily } = normalizeHardwareConfig(mod.hardwareConfig, catalog);
      const depth = interiorDepth(mod);
      if (slideFamily === null) {
        warnings.push({
          code: 'no-slide-family',
          message: 'Elegí una familia de correderas para armar las cajas de los cajones.',
          compartmentId: firstDrawer.id,
        });
      } else if (slideForDepth(catalog, slideFamily, depth) === null) {
        warnings.push({
          code: 'no-slide',
          message: `No hay corredera para un fondo de ${Math.round(depth * 1000)} mm`,
          compartmentId: firstDrawer.id,
        });
      }
    }
  }
  return warnings;
}
