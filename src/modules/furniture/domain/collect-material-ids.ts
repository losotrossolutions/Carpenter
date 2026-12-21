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

/** Returns the distinct material ids referenced by a furniture materialConfig. */
export function collectMaterialIds(config: MaterialConfigRefs): Set<string> {
  const ids = new Set<string>([
    config.defaultMaterialId,
    ...Object.values(config.overrides.panels),
    ...Object.values(config.overrides.shelves),
    ...Object.values(config.overrides.compartments),
    ...Object.values(config.overrides.fronts ?? {}),
  ]);
  if (config.frontsMaterialId) ids.add(config.frontsMaterialId);
  return ids;
}
