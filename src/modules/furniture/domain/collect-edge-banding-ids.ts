export type EdgeConfigRefs = {
  defaultEdgeBandingId: string | null;
  overrides: Record<string, Partial<Record<string, string | null>>>;
};

/** Returns the distinct edge banding ids referenced by a furniture edgeConfig (nulls ignored). */
export function collectEdgeBandingIds(config: EdgeConfigRefs): Set<string> {
  const ids = new Set<string>();
  if (config.defaultEdgeBandingId) ids.add(config.defaultEdgeBandingId);
  for (const sides of Object.values(config.overrides)) {
    for (const id of Object.values(sides)) {
      if (id) ids.add(id);
    }
  }
  return ids;
}
