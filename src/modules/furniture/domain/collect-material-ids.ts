export type MaterialConfigRefs = {
  defaultMaterialId: string;
  overrides: {
    panels: Record<string, string>;
    shelves: Record<string, string>;
    compartments: Record<string, string>;
  };
};

/** Returns the distinct material ids referenced by a furniture materialConfig. */
export function collectMaterialIds(config: MaterialConfigRefs): Set<string> {
  return new Set<string>([
    config.defaultMaterialId,
    ...Object.values(config.overrides.panels),
    ...Object.values(config.overrides.shelves),
    ...Object.values(config.overrides.compartments),
  ]);
}
