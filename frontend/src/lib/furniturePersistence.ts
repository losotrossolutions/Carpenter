import type { FurnitureCatalog, FurnitureModule } from '@core/types';
import { normalizeFurnitureModule } from '@core/structure';
import { resolveConstruction } from '@core/construction';
import type { FurnitureCreatePayload, FurniturePatchPayload } from '@/services/api';
import type { Furniture } from '@/services/types';

/** Mapea un mueble de la API al módulo del editor (metros), normalizado. */
export function furnitureToModule(
  f: Furniture,
  catalog: FurnitureCatalog,
): FurnitureModule {
  const mod = normalizeFurnitureModule(
    {
      id: f.id,
      type: f.type as FurnitureModule['type'],
      width: f.width,
      height: f.height,
      depth: f.depth,
      thickness: f.thickness,
      compartments: f.compartments.map((c) => ({
        id: c.id,
        width: c.width,
        sections: c.sections.map((s) => ({ id: s.id, height: s.height })),
      })),
      hasBackPanel: f.hasBackPanel,
      construction: f.construction,
      posX: f.posX,
      posZ: f.posZ,
      frameColor: f.frameColor,
      materialConfig: f.materialConfig,
      edgeConfig: f.edgeConfig,
      fronts: f.fronts,
      hardwareConfig: f.hardwareConfig,
    },
    catalog,
  );
  // La normalización no lleva el nombre: las descripciones del presupuesto lo usan.
  return f.name ? { ...mod, name: f.name } : mod;
}

/**
 * Campos persistibles de un módulo (sin `shelves` legacy). `laborMinutesOverride`: un número o
 * null se envía (null lo borra); undefined no lo toca.
 */
export function moduleToPatchPayload(
  mod: FurnitureModule,
  laborMinutesOverride?: number | null,
): FurniturePatchPayload {
  const cfg = mod.materialConfig;
  return {
    ...(laborMinutesOverride !== undefined ? { laborMinutesOverride } : {}),
    type: mod.type,
    width: mod.width,
    height: mod.height,
    depth: mod.depth,
    thickness: mod.thickness,
    hasBackPanel: mod.hasBackPanel,
    construction: resolveConstruction(mod),
    posX: mod.posX,
    posZ: mod.posZ,
    frameColor: mod.frameColor,
    compartments: mod.compartments.map((c) => ({
      id: c.id,
      width: c.width,
      sections: c.sections.map((s) => ({ id: s.id, height: s.height })),
    })),
    ...(cfg
      ? {
          materialConfig: {
            defaultMaterialId: cfg.defaultMaterialId,
            ...(cfg.frontsMaterialId ? { frontsMaterialId: cfg.frontsMaterialId } : {}),
            overrides: {
              panels: { ...cfg.overrides.panels },
              shelves: { ...cfg.overrides.shelves },
              compartments: { ...(cfg.overrides.compartments ?? {}) },
              fronts: { ...(cfg.overrides.fronts ?? {}) },
            },
          },
        }
      : {}),
    fronts: Object.fromEntries(
      Object.entries(mod.fronts ?? {}).map(([cid, zones]) => [cid, zones.map((z) => ({ ...z }))]),
    ),
    ...(mod.hardwareConfig ? { hardwareConfig: { ...mod.hardwareConfig } } : {}),
    ...(mod.edgeConfig
      ? {
          edgeConfig: {
            defaultEdgeBandingId: mod.edgeConfig.defaultEdgeBandingId,
            overrides: Object.fromEntries(
              Object.entries(mod.edgeConfig.overrides).map(([k, v]) => [k, { ...v }]),
            ),
          },
        }
      : {}),
  };
}

/** Payload de creación: el id lo genera el cliente. */
export function moduleToCreatePayload(
  mod: FurnitureModule,
  projectId: string,
): FurnitureCreatePayload {
  return {
    ...(moduleToPatchPayload(mod) as Omit<FurnitureCreatePayload, 'id' | 'projectId'>),
    id: mod.id,
    projectId,
  };
}
