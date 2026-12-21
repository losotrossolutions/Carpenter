import type { FrontKind, FurnitureModule } from '@core/types';

/** Partes de un id de pieza de frente `front-{cid}-z{n}[-l|-r]`, o null si no lo es. */
export function parseFrontPanelId(
  panelId: string,
): { compartmentId: string; zoneIndex: number; leaf: 'l' | 'r' | null } | null {
  const m = /^front-(.+)-z(\d+)(?:-([lr]))?$/.exec(panelId);
  if (!m) return null;
  return {
    compartmentId: m[1],
    zoneIndex: Number(m[2]),
    leaf: (m[3] as 'l' | 'r' | undefined) ?? null,
  };
}

/** Tipo (puerta o cajón) de la zona a la que pertenece la pieza, si existe en el mueble. */
export function frontKindOfPanel(mod: Pick<FurnitureModule, 'fronts'>, panelId: string): FrontKind | null {
  const parsed = parseFrontPanelId(panelId);
  if (!parsed) return null;
  return mod.fronts?.[parsed.compartmentId]?.[parsed.zoneIndex]?.kind ?? null;
}

/** Nombre de la pieza de frente para la interfaz. */
export function frontPanelLabel(mod: Pick<FurnitureModule, 'fronts'>, panelId: string): string {
  return frontKindOfPanel(mod, panelId) === 'drawer' ? 'Frente de cajón' : 'Puerta';
}
