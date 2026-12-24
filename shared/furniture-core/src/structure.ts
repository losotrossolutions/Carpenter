import type {
  FurnitureCatalog,
  FurnitureCompartment,
  FurnitureModule,
  FurnitureSection,
  FurnitureShelfLegacy,
} from './types';
import { resolveConstruction } from './construction';
import { normalizeEdgeConfig } from './edges';
import { normalizeFronts } from './fronts';
import { normalizeHardwareConfig } from './hardwareCatalog';
import { normalizeMaterialConfig, resolveBoardMaterialId } from './materials';

/** Mínimo ancho de vano (50 mm). Unidades siempre en metros. */
export const MIN_COMPARTMENT_WIDTH_M = 0.05;
export const MAX_COMPARTMENTS = 20;

/** Mínimo alto de sección / hueco entre juntas (24 mm). */
export const MIN_SECTION_HEIGHT_M = 0.024;

/** Redondeo a milímetros en metros (evita arrastre float). */
export function roundWidthM(w: number): number {
  return Math.round(w * 1000) / 1000;
}

export function newId(): string {
  return crypto.randomUUID();
}

export function makeEqualCompartments(totalWidth: number, count: number): FurnitureCompartment[] {
  const n = Math.max(1, Math.min(MAX_COMPARTMENTS, Math.floor(count)));
  const w = Math.max(MIN_COMPARTMENT_WIDTH_M * n, totalWidth) / n;
  return Array.from({ length: n }, () => ({ id: newId(), width: w, sections: [] }));
}

/** Suma de alturas de secciones (debe coincidir con altura interior útil). */
export function sectionsTotalM(sections: Pick<FurnitureSection, 'height'>[]): number {
  return sections.reduce((a, s) => a + s.height, 0);
}

/** Altura interior vertical útil (m), igual para todos los vanos de un módulo. */
export function compartmentInnerClearM(mod: Pick<FurnitureModule, 'width' | 'height' | 'depth' | 'thickness'>): number {
  const { yMin, yMax } = innerVerticalShelfBounds(mod as FurnitureModule);
  return roundWidthM(yMax - yMin);
}

/** True si `v` (m) ya es múltiplo de 1 mm. */
function isWholeMm(v: number): boolean {
  const mm = v * 1000;
  return Math.abs(mm - Math.round(mm)) < 1e-6;
}

/** True si todas las medidas están en mm, respetan el mínimo y suman el total (tolerancia 0,5 mm). */
function alreadyFits(values: number[], totalM: number, minM: number): boolean {
  if (!values.every((v) => isWholeMm(v) && v >= minM - 1e-9)) return false;
  const sumMm = values.reduce((a, v) => a + v, 0) * 1000;
  return Math.abs(sumMm - totalM * 1000) <= 0.5 + 1e-6;
}

/**
 * Redondea a mm las medidas deseadas (respetando el mínimo) y reparte la diferencia con el total
 * (también en mm) desde el último elemento hacia el primero entre los que tengan margen.
 * Si `n × mínimo` supera el total no es factible y quedan todos al mínimo.
 */
function fitToTotalMm(desired: number[], totalM: number, minM: number): number[] {
  const minU = Math.round(minM * 1000);
  const units = desired.map((v) => Math.max(minU, Math.round(v * 1000)));
  let diff = Math.round(totalM * 1000) - units.reduce((a, u) => a + u, 0);
  if (diff > 0) {
    units[units.length - 1] += diff;
  } else {
    for (let i = units.length - 1; i >= 0 && diff < 0; i--) {
      const take = Math.min(units[i] - minU, -diff);
      units[i] -= take;
      diff += take;
    }
  }
  return units.map((u) => u / 1000);
}

/** Ajusta alturas para que sumen `innerClear` respetando mínimos (idempotente si es factible). */
export function fixSectionsSum(sections: FurnitureSection[], innerClear: number): FurnitureSection[] {
  const minH = MIN_SECTION_HEIGHT_M;
  if (sections.length === 0) return [{ id: newId(), height: roundWidthM(innerClear) }];
  if (sections.length === 1) {
    return [{ ...sections[0], height: roundWidthM(innerClear) }];
  }
  if (alreadyFits(sections.map((s) => s.height), innerClear, minH)) {
    return sections.map((s) => ({ ...s, height: roundWidthM(s.height) }));
  }
  const clamped = sections.map((s) => roundWidthM(Math.max(minH, s.height)));
  const sum = clamped.reduce((a, h) => a + h, 0);
  const desired = clamped.map((h) => (sum > 0 ? h * (innerClear / sum) : innerClear / clamped.length));
  const heights = fitToTotalMm(desired, innerClear, minH);
  return sections.map((s, i) => ({ ...s, height: heights[i] }));
}

function legacyShelvesToSections(
  shelves: Pick<FurnitureShelfLegacy, 'height'>[],
  yMin: number,
  innerClear: number,
): FurnitureSection[] {
  if (shelves.length === 0) return [{ id: newId(), height: roundWidthM(innerClear) }];
  const ys = shelves.map((s) => s.height).sort((a, b) => a - b);
  const yTop = yMin + innerClear;
  const cuts = [yMin, ...ys, yTop];
  const segs: FurnitureSection[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const h = roundWidthM(cuts[i] - cuts[i - 1]);
    if (h >= MIN_SECTION_HEIGHT_M - 1e-9) segs.push({ id: newId(), height: h });
  }
  if (segs.length === 0) return [{ id: newId(), height: roundWidthM(innerClear) }];
  return fixSectionsSum(segs, innerClear);
}

function ensureCompartmentSections(
  c: FurnitureCompartment,
  yMin: number,
  innerClear: number,
  legacy: FurnitureShelfLegacy[],
): FurnitureCompartment {
  let sections = c.sections;
  if (!sections || sections.length === 0) {
    const mine = legacy.filter((s) => s.compartmentId === c.id);
    sections =
      mine.length > 0 ? legacyShelvesToSections(mine, yMin, innerClear) : [{ id: newId(), height: roundWidthM(innerClear) }];
  } else {
    sections = fixSectionsSum(
      sections.map((s) => ({ id: s.id, height: s.height })),
      innerClear,
    );
  }
  return { ...c, sections };
}

/** Reparte el ancho total entre los vanos manteniendo proporciones aproximadas. */
export function scaleCompartmentsToTotal(
  compartments: FurnitureCompartment[],
  totalW: number,
): FurnitureCompartment[] {
  if (compartments.length === 0) {
    return [{ id: newId(), width: Math.max(MIN_COMPARTMENT_WIDTH_M, totalW), sections: [] }];
  }
  const widths = compartments.map((c) => c.width);
  if (alreadyFits(widths, totalW, MIN_COMPARTMENT_WIDTH_M)) {
    // Solo limpia el ruido de coma flotante: ya son múltiplos de 1 mm.
    return compartments.map((c) => ({ ...c, width: roundWidthM(c.width) }));
  }
  const sum = widths.reduce((s, w) => s + w, 0);
  const desired =
    sum > 0 ? widths.map((w) => w * (totalW / sum)) : widths.map(() => totalW / widths.length);
  const fitted = fitToTotalMm(desired, totalW, MIN_COMPARTMENT_WIDTH_M);
  return compartments.map((c, i) => ({ ...c, width: fitted[i] }));
}

export function nudgeDivider(
  compartments: FurnitureCompartment[],
  boundaryIndex: number,
  deltaW: number,
): FurnitureCompartment[] | null {
  const left = boundaryIndex;
  const right = boundaryIndex + 1;
  if (right >= compartments.length || left < 0) return null;
  const next = compartments.map((c) => ({ ...c, sections: c.sections.map((s) => ({ ...s })) }));
  const minW = MIN_COMPARTMENT_WIDTH_M;
  const L = next[left].width;
  const R = next[right].width;
  const pair = L + R;
  if (pair < 2 * minW - 1e-12) {
    const half = roundWidthM(pair / 2);
    next[left] = { ...next[left], width: half };
    next[right] = { ...next[right], width: roundWidthM(pair - half) };
    return next;
  }
  let newL = roundWidthM(L + deltaW);
  newL = Math.max(minW, Math.min(newL, pair - minW));
  const newR = roundWidthM(pair - newL);
  next[left] = { ...next[left], width: newL };
  next[right] = { ...next[right], width: newR };
  return next;
}

export function setCompartmentWidth(
  compartments: FurnitureCompartment[],
  compartmentId: string,
  newWidth: number,
  totalW: number,
): FurnitureCompartment[] {
  const idx = compartments.findIndex((c) => c.id === compartmentId);
  if (idx < 0) return compartments.map((c) => ({ ...c, sections: c.sections.map((s) => ({ ...s })) }));
  const n = compartments.length;
  const minW = MIN_COMPARTMENT_WIDTH_M;
  if (n === 1) {
    return [{ ...compartments[0], width: roundWidthM(Math.max(minW, totalW)), sections: compartments[0].sections.map((s) => ({ ...s })) }];
  }
  const othersMin = (n - 1) * minW;
  let w = roundWidthM(newWidth);
  w = Math.max(minW, Math.min(w, totalW - othersMin));
  const rem = totalW - w;
  const sumOther = compartments.reduce((s, c, i) => (i === idx ? s : s + c.width), 0);
  const out: FurnitureCompartment[] = compartments.map((c, i) => {
    if (i === idx) return { ...c, width: w, sections: c.sections.map((s) => ({ ...s })) };
    const prop = sumOther > 0 ? (c.width / sumOther) * rem : rem / (n - 1);
    return { ...c, width: Math.max(minW, roundWidthM(prop)), sections: c.sections.map((s) => ({ ...s })) };
  });
  let diff = totalW - out.reduce((a, c) => a + c.width, 0);
  const last = out.length - 1;
  const adjustIdx = last === idx ? Math.max(0, last - 1) : last;
  const maxAdj = totalW - out.reduce((a, c, j) => a + (j === adjustIdx ? 0 : c.width), 0);
  let adjW = roundWidthM(out[adjustIdx].width + diff);
  adjW = Math.max(minW, Math.min(maxAdj, adjW));
  out[adjustIdx] = { ...out[adjustIdx], width: adjW };
  diff = totalW - out.reduce((a, c) => a + c.width, 0);
  if (Math.abs(diff) > 1e-5) {
    const maxIdx = totalW - out.reduce((a, c, j) => a + (j === idx ? 0 : c.width), 0);
    const nw = roundWidthM(out[idx].width + diff);
    out[idx] = { ...out[idx], width: Math.max(minW, Math.min(maxIdx, nw)) };
  }
  return out;
}

export function addCompartment(compartments: FurnitureCompartment[]): FurnitureCompartment[] {
  if (compartments.length >= MAX_COMPARTMENTS) return compartments;
  const donorIdx = compartments.reduce(
    (best, c, i, arr) => (c.width > arr[best].width ? i : best),
    0,
  );
  if (compartments[donorIdx].width < MIN_COMPARTMENT_WIDTH_M * 2 + 1e-6) return compartments;
  const donor = compartments[donorIdx];
  const cloneSections: FurnitureSection[] =
    donor.sections?.length > 0
      ? donor.sections.map((s) => ({ id: newId(), height: s.height }))
      : [];
  const next = compartments.map((c, i) =>
    i === donorIdx ? { ...c, width: c.width - MIN_COMPARTMENT_WIDTH_M } : { ...c },
  );
  return [
    ...next.map((c) => ({ ...c, sections: c.sections.map((s) => ({ ...s })) })),
    { id: newId(), width: MIN_COMPARTMENT_WIDTH_M, sections: cloneSections },
  ];
}

export function removeCompartment(
  compartments: FurnitureCompartment[],
  compartmentId: string,
): FurnitureCompartment[] {
  if (compartments.length <= 1) return compartments;
  const idx = compartments.findIndex((c) => c.id === compartmentId);
  if (idx < 0) return compartments;
  const w = compartments[idx].width;
  const rest = compartments.filter((c) => c.id !== compartmentId);
  const mergeInto = Math.max(0, idx - 1);
  rest[mergeInto] = {
    ...rest[mergeInto],
    width: rest[mergeInto].width + w,
    sections: rest[mergeInto].sections.map((s) => ({ ...s })),
  };
  return rest;
}

/**
 * Rango Y paramétrico de secciones y baldas: de 0 a la altura exterior del módulo.
 * Las cotas «Hueco» y la suma de tramos coinciden con la cota total (sin restar espesor de tapas).
 */
export function innerVerticalShelfBounds(mod: FurnitureModule): { yMin: number; yMax: number } {
  const H = Math.max(0.08, mod.height);
  return { yMin: 0, yMax: H };
}

/** Suelo de la junta entre `sections[boundaryIndex]` y `sections[boundaryIndex+1]` (coord. Y desde suelo del mueble, m). */
export function boundaryFloorY(
  sections: FurnitureSection[],
  boundaryIndex: number,
  yMin: number,
): number {
  let cum = yMin;
  for (let i = 0; i <= boundaryIndex; i++) cum += sections[i].height;
  return cum;
}

/** Parte el tramo `sectionIndex` por la mitad (nueva junta horizontal). */
export function addShelfMidInSection(
  compartments: FurnitureCompartment[],
  compartmentId: string,
  sectionIndex: number,
  mod: Pick<FurnitureModule, 'width' | 'height' | 'depth' | 'thickness'>,
): FurnitureCompartment[] {
  const c = compartments.find((x) => x.id === compartmentId);
  if (!c?.sections?.length || sectionIndex < 0 || sectionIndex >= c.sections.length) {
    return compartments.map((co) => ({ ...co, sections: co.sections.map((s) => ({ ...s })) }));
  }
  if (c.sections[sectionIndex].height < 2 * MIN_SECTION_HEIGHT_M - 1e-9) {
    return compartments.map((co) => ({ ...co, sections: co.sections.map((s) => ({ ...s })) }));
  }
  const { yMin } = innerVerticalShelfBounds(mod as FurnitureModule);
  let cum = yMin;
  for (let i = 0; i < sectionIndex; i++) cum += c.sections[i].height;
  const yMid = cum + c.sections[sectionIndex].height / 2;
  return addShelfAtFloorY(compartments, compartmentId, yMid, mod);
}

/** Inserta una junta/balda en `yFloor` dentro del vano (parte la sección que lo contiene). */
export function addShelfAtFloorY(
  compartments: FurnitureCompartment[],
  compartmentId: string,
  yFloor: number,
  mod: Pick<FurnitureModule, 'width' | 'height' | 'depth' | 'thickness'>,
): FurnitureCompartment[] {
  const { yMin, yMax } = innerVerticalShelfBounds(mod as FurnitureModule);
  const inner = compartmentInnerClearM(mod);
  const y = Math.min(yMax - MIN_SECTION_HEIGHT_M, Math.max(yMin + MIN_SECTION_HEIGHT_M, yFloor));
  return compartments.map((c) => {
    if (c.id !== compartmentId) return { ...c, sections: c.sections.map((s) => ({ ...s })) };
    const secs = c.sections.map((s) => ({ ...s }));
    let cum = yMin;
    for (let i = 0; i < secs.length; i++) {
      const bottom = cum;
      const top = cum + secs[i].height;
      if (y > bottom && y < top) {
        const hBelow = roundWidthM(y - bottom);
        const hAbove = roundWidthM(top - y);
        if (hBelow < MIN_SECTION_HEIGHT_M || hAbove < MIN_SECTION_HEIGHT_M) return { ...c, sections: secs };
        const newSecs: FurnitureSection[] = [
          ...secs.slice(0, i),
          { id: newId(), height: hBelow },
          { id: newId(), height: hAbove },
          ...secs.slice(i + 1),
        ];
        return { ...c, sections: fixSectionsSum(newSecs, inner) };
      }
      cum = top;
    }
    return { ...c, sections: secs };
  });
}

/** Elimina la junta `boundaryIndex` (fusiona dos secciones adyacentes). */
export function removeShelfAtBoundary(
  compartments: FurnitureCompartment[],
  compartmentId: string,
  boundaryIndex: number,
  innerClear: number,
): FurnitureCompartment[] {
  return compartments.map((c) => {
    if (c.id !== compartmentId) return { ...c, sections: c.sections.map((s) => ({ ...s })) };
    const secs = c.sections.map((s) => ({ ...s }));
    if (boundaryIndex < 0 || boundaryIndex >= secs.length - 1) return { ...c, sections: secs };
    const merged = roundWidthM(secs[boundaryIndex].height + secs[boundaryIndex + 1].height);
    const newSecs: FurnitureSection[] = [
      ...secs.slice(0, boundaryIndex),
      { id: secs[boundaryIndex].id, height: merged },
      ...secs.slice(boundaryIndex + 2),
    ];
    return { ...c, sections: fixSectionsSum(newSecs, innerClear) };
  });
}

/** Arrastre horizontal de balda: solo cambian `sections[b]` y `sections[b+1]`. */
export function nudgeSectionBoundary(
  compartments: FurnitureCompartment[],
  compartmentId: string,
  boundaryIndex: number,
  deltaH: number,
): FurnitureCompartment[] {
  return compartments.map((c) => {
    if (c.id !== compartmentId) return { ...c, sections: c.sections.map((s) => ({ ...s })) };
    const secs = c.sections.map((s) => ({ ...s }));
    const b = boundaryIndex;
    if (b < 0 || b >= secs.length - 1) return { ...c, sections: secs };
    const pair = secs[b].height + secs[b + 1].height;
    let newLow = roundWidthM(secs[b].height + deltaH);
    newLow = Math.max(MIN_SECTION_HEIGHT_M, Math.min(newLow, pair - MIN_SECTION_HEIGHT_M));
    const newHigh = roundWidthM(pair - newLow);
    secs[b] = { ...secs[b], height: newLow };
    secs[b + 1] = { ...secs[b + 1], height: newHigh };
    return { ...c, sections: secs };
  });
}

/** Mueve la junta `boundaryIndex` a la cota Y desde el suelo del mueble. */
export function setBoundaryFloorY(
  compartments: FurnitureCompartment[],
  compartmentId: string,
  boundaryIndex: number,
  yFloor: number,
  yMin: number,
): FurnitureCompartment[] {
  return compartments.map((c) => {
    if (c.id !== compartmentId) return { ...c, sections: c.sections.map((s) => ({ ...s })) };
    const secs = c.sections.map((s) => ({ ...s }));
    const b = boundaryIndex;
    if (b < 0 || b >= secs.length - 1) return { ...c, sections: secs };
    let cum = yMin;
    for (let i = 0; i < b; i++) cum += secs[i].height;
    const bottom = cum;
    const pairTop = bottom + secs[b].height + secs[b + 1].height;
    const y = Math.min(pairTop - MIN_SECTION_HEIGHT_M, Math.max(bottom + MIN_SECTION_HEIGHT_M, yFloor));
    const newHb = roundWidthM(y - bottom);
    const newHb1 = roundWidthM(pairTop - y);
    secs[b] = { ...secs[b], height: newHb };
    secs[b + 1] = { ...secs[b + 1], height: newHb1 };
    return { ...c, sections: secs };
  });
}

/** Fija la altura útil de una sección; compensa con la sección superior o inferior. */
export function setSectionHeight(
  compartments: FurnitureCompartment[],
  compartmentId: string,
  sectionIndex: number,
  newHeightM: number,
  innerClear: number,
): FurnitureCompartment[] {
  return compartments.map((c) => {
    if (c.id !== compartmentId) return { ...c, sections: c.sections.map((s) => ({ ...s })) };
    const secs = c.sections.map((s) => ({ ...s }));
    const i = sectionIndex;
    if (i < 0 || i >= secs.length) return { ...c, sections: secs };
    if (secs.length === 1) {
      secs[0] = { ...secs[0], height: roundWidthM(innerClear) };
      return { ...c, sections: fixSectionsSum(secs, innerClear) };
    }
    const want = roundWidthM(newHeightM);
    if (i < secs.length - 1) {
      const pair = secs[i].height + secs[i + 1].height;
      const hi = Math.min(pair - MIN_SECTION_HEIGHT_M, Math.max(MIN_SECTION_HEIGHT_M, want));
      secs[i] = { ...secs[i], height: hi };
      secs[i + 1] = { ...secs[i + 1], height: roundWidthM(pair - hi) };
    } else {
      const pair = secs[i - 1].height + secs[i].height;
      const hi = Math.min(pair - MIN_SECTION_HEIGHT_M, Math.max(MIN_SECTION_HEIGHT_M, want));
      secs[i] = { ...secs[i], height: hi };
      secs[i - 1] = { ...secs[i - 1], height: roundWidthM(pair - hi) };
    }
    return { ...c, sections: fixSectionsSum(secs, innerClear) };
  });
}

export function defaultShelfSplitFloorY(mod: FurnitureModule, compartmentId: string): number {
  const { yMin, yMax } = innerVerticalShelfBounds(mod);
  const c = mod.compartments.find((x) => x.id === compartmentId);
  if (!c?.sections?.length) return (yMin + yMax) / 2;
  let maxH = 0;
  let maxI = 0;
  let cum = yMin;
  for (let i = 0; i < c.sections.length; i++) {
    if (c.sections[i].height > maxH) {
      maxH = c.sections[i].height;
      maxI = i;
    }
  }
  cum = yMin + c.sections.slice(0, maxI).reduce((s, x) => s + x.height, 0);
  return cum + c.sections[maxI].height / 2;
}

export function normalizeFurnitureModule(
  mod: FurnitureModule,
  catalog: FurnitureCatalog,
): FurnitureModule {
  const W = Math.max(0.08, mod.width);
  const H = Math.max(0.08, mod.height);
  const D = Math.max(0.08, mod.depth);
  const maxT = Math.min(W, H, D) / 3;
  const t = Math.min(maxT, Math.max(0.006, mod.thickness));

  let compartments = mod.compartments;
  if (!compartments.length) {
    compartments = makeEqualCompartments(W, 2);
  }
  compartments = scaleCompartmentsToTotal(compartments, W);

  const partialMod = { ...mod, width: W, height: H, depth: D, thickness: t, compartments };
  const { yMin, yMax } = innerVerticalShelfBounds(partialMod as FurnitureModule);
  const innerClear = roundWidthM(yMax - yMin);

  const legacyShelves: FurnitureShelfLegacy[] = mod.shelves ?? [];

  compartments = compartments.map((c) => ensureCompartmentSections(c, yMin, innerClear, legacyShelves));

  const construction = resolveConstruction(mod);
  if (
    construction.back.materialId !== undefined &&
    catalog.boards.length > 0 &&
    !catalog.boards.some((m) => m.id === construction.back.materialId)
  ) {
    delete construction.back.materialId;
  }
  if (
    construction.drawers.boxMaterialId !== undefined &&
    catalog.boards.length > 0 &&
    !catalog.boards.some((m) => m.id === construction.drawers.boxMaterialId)
  ) {
    delete construction.drawers.boxMaterialId;
  }

  const merged: FurnitureModule = {
    id: mod.id,
    type: mod.type,
    width: W,
    height: H,
    depth: D,
    thickness: t,
    compartments,
    hasBackPanel: construction.back.type !== 'none',
    construction,
    posX: mod.posX,
    posZ: mod.posZ,
    frameColor: mod.frameColor,
  };
  // Después de fijar alto y vanos: si cambió el alto, las zonas se reescalan.
  merged.fronts = normalizeFronts(merged, mod.fronts);
  merged.materialConfig = normalizeMaterialConfig(merged, mod.materialConfig, catalog);
  /**
   * La trasera queda fijada (aun con tipo `none`: la usa el fondo de cajón) para que un tablero
   * nuevo en el catálogo no cambie muebles existentes.
   */
  if (construction.back.materialId === undefined && catalog.boards.length > 0) {
    construction.back.materialId = resolveBoardMaterialId(
      merged,
      { id: 'panel-back', role: 'back' },
      catalog,
    );
  }
  merged.edgeConfig = normalizeEdgeConfig(merged, mod.edgeConfig, catalog);
  merged.hardwareConfig = normalizeHardwareConfig(mod.hardwareConfig, catalog);

  return merged;
}
