export type HardwareConfigRefs = {
  hingeId?: string | null;
  slideFamily?: string | null;
  handleId?: string | null;
};

export type HardwareRefs = {
  /** Hardware ids (hinge and handle). */
  ids: Set<string>;
  /** Slide families (the slide length is chosen by the engine, so there is no id). */
  families: Set<string>;
};

/** Returns the hardware ids and slide families referenced by a hardwareConfig (nulls ignored). */
export function collectHardwareRefs(config: HardwareConfigRefs): HardwareRefs {
  const ids = new Set<string>();
  const families = new Set<string>();
  if (config.hingeId) ids.add(config.hingeId);
  if (config.handleId) ids.add(config.handleId);
  if (config.slideFamily) families.add(config.slideFamily);
  return { ids, families };
}
