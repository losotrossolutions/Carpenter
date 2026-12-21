export type MaterialConfigRefs = {
  defaultMaterialId: string;
  /** Default material of the fronts (optional: old clients do not send it). */
  frontsMaterialId?: string;
  overrides: {
    panels: Record<string, string>;
    shelves: Record<string, string>;
    compartments: Record<string, string>;
    fronts?: Record<string, string>;
  };
};

/** Material ids a furniture construction references (back panel and drawer boxes). */
export type ConstructionMaterialRefs = {
  back?: { materialId?: string };
  drawers?: { boxMaterialId?: string };
};

/**
 * Returns the distinct material ids referenced by a furniture materialConfig and, when given, by
 * its construction (`back.materialId` and `drawers.boxMaterialId`).
 */
export function collectMaterialIds(
  config: MaterialConfigRefs,
  construction?: ConstructionMaterialRefs,
): Set<string> {
  const ids = new Set<string>([
    config.defaultMaterialId,
    ...Object.values(config.overrides.panels),
    ...Object.values(config.overrides.shelves),
    ...Object.values(config.overrides.compartments),
    ...Object.values(config.overrides.fronts ?? {}),
  ]);
  if (config.frontsMaterialId) ids.add(config.frontsMaterialId);
  if (construction?.back?.materialId) ids.add(construction.back.materialId);
  if (construction?.drawers?.boxMaterialId) ids.add(construction.drawers.boxMaterialId);
  return ids;
}
