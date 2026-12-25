import { interiorDepth, resolveConstruction } from './construction';
import type { CutPiece } from './cutList';
import { doorHingeSide, drawerPanelId, frontPanelId, hingeCount } from './fronts';
import { buildFurniturePanels, type PanelRole, type PanelSpec } from './geometry';
import { normalizeHardwareConfig, slideForDepth } from './hardwareCatalog';
import {
  shelfPanelFullId,
  type EdgeSide,
  type FurnitureCatalog,
  type FurnitureModule,
  type HardwareRef,
} from './types';

/** Medidas de perforación de una bisagra de cazoleta y su placa de montaje (spec 008). */
export const DEFAULT_HINGE_DRILLING = {
  cupDiameterM: 0.035,
  cupDepthM: 0.013,
  /** Del canto de las bisagras de la puerta al centro de la cazoleta. */
  cupEdgeDistanceM: 0.022,
  /** De los extremos de la puerta a la primera y la última cazoleta. */
  endOffsetM: 0.1,
  /** Del canto delantero del panel a la línea de agujeros de la placa (sistema 32). */
  plateSetbackM: 0.037,
  /** Entre los dos agujeros de la placa, centrados en la altura de la cazoleta. */
  plateHoleSpacingM: 0.032,
  plateHoleDiameterM: 0.005,
  plateHoleDepthM: 0.012,
};

/** Medidas de perforación de una corredera en los paneles del cuerpo (spec 008). */
export const DEFAULT_SLIDE_DRILLING = {
  /** Del borde inferior del lateral de la caja al eje de la corredera. */
  axisHeightM: 0.0225,
  /** Distancias desde el canto delantero; null = regla de sistema 32 (`slideHolesFromFrontM`). */
  holesFromFrontM: null as number[] | null,
  holeDiameterM: 0.005,
  holeDepthM: 0.012,
};

/** Soportes de balda (spec 008). */
export const SHELF_PIN = {
  diameterM: 0.005,
  depthM: 0.01,
  /** Del canto delantero y del fondo interior a cada soporte. */
  setbackM: 0.037,
  /** De la cara inferior de la balda al centro del agujero. */
  belowM: 0.005,
};

/** Puertas más bajas no llevan cazoletas (y `furnitureWarnings` avisa). */
export const MIN_HINGE_DOOR_HEIGHT_M = 0.1;

/** @deprecated Usar {@link DEFAULT_HINGE_DRILLING} y {@link MIN_HINGE_DOOR_HEIGHT_M}. */
export const HINGE_CUP = {
  diameterM: DEFAULT_HINGE_DRILLING.cupDiameterM,
  depthM: DEFAULT_HINGE_DRILLING.cupDepthM,
  edgeDistanceM: DEFAULT_HINGE_DRILLING.cupEdgeDistanceM,
  endOffsetM: DEFAULT_HINGE_DRILLING.endOffsetM,
  minDoorHeightM: MIN_HINGE_DOOR_HEIGHT_M,
};

/**
 * Los valores por defecto pisados por las medidas numéricas cargadas en el herraje; las claves que
 * no son de ese tipo se ignoran.
 */
function withOwnNumbers<T extends object>(defaults: T, own: object | null | undefined): T {
  const out = { ...defaults } as Record<string, unknown>;
  for (const [key, value] of Object.entries(own ?? {})) {
    if (key in out && typeof value === 'number' && Number.isFinite(value)) out[key] = value;
  }
  return out as T;
}

/** Medidas de una bisagra, completas: lo que no carga toma `DEFAULT_HINGE_DRILLING`. */
export function resolveHingeDrilling(
  ref: Pick<HardwareRef, 'drilling'> | null | undefined,
): typeof DEFAULT_HINGE_DRILLING {
  return withOwnNumbers(DEFAULT_HINGE_DRILLING, ref?.drilling);
}

/**
 * Medidas de una corredera, completas: lo que no carga toma `DEFAULT_SLIDE_DRILLING`
 * (`holesFromFrontM` null o ausente = regla de sistema 32).
 */
export function resolveSlideDrilling(
  ref: Pick<HardwareRef, 'drilling'> | null | undefined,
): typeof DEFAULT_SLIDE_DRILLING {
  const own = ref?.drilling;
  const holes = own && 'holesFromFrontM' in own ? own.holesFromFrontM : null;
  return {
    ...withOwnNumbers(DEFAULT_SLIDE_DRILLING, own),
    holesFromFrontM: holes ? [...holes] : null,
  };
}

/** Medidas de la bisagra elegida en el mueble; null si no lleva bisagra. */
export function moduleHingeDrilling(
  mod: FurnitureModule,
  catalog: FurnitureCatalog,
): typeof DEFAULT_HINGE_DRILLING | null {
  const { hingeId } = normalizeHardwareConfig(mod.hardwareConfig, catalog);
  if (hingeId === null) return null;
  return resolveHingeDrilling(catalog.hardware.find((h) => h.id === hingeId));
}

/**
 * Distancias (m) desde el canto delantero a los agujeros de una corredera de largo `lengthM`:
 * las de `holesFromFrontM` o, si es null, la regla de sistema 32: el primero a 37 mm, el último
 * en el mayor `37 + 32·k ≤ L − 20 mm` y, desde 0,35 m, uno intermedio en `37 + 32·⌊k/2⌋`.
 */
export function slideHolesFromFrontM(
  lengthM: number,
  drilling: typeof DEFAULT_SLIDE_DRILLING = DEFAULT_SLIDE_DRILLING,
): number[] {
  if (drilling.holesFromFrontM) return [...drilling.holesFromFrontM];
  // En décimas de milímetro (enteros), sin ruido de coma flotante.
  const length = Math.round(lengthM * 1e4);
  const k = Math.floor((length - 200 - 370) / 320);
  if (k < 0) return [];
  const steps = length >= 3_500 ? [0, Math.floor(k / 2), k] : [0, k];
  return [...new Set(steps)].map((n) => (370 + 320 * n) / 1e4);
}

export type MachiningOp =
  | { kind: 'drill'; x: number; y: number; diameterM: number; depthM: number }
  /** Rectángulo rebajado (ranura): esquina inferior izquierda y medidas. */
  | { kind: 'pocket'; x: number; y: number; sizeX: number; sizeY: number; depthM: number };

export type PieceMachining = {
  ref: string;
  /** true si el dibujo está reflejado respecto de la vista estándar del despiece. */
  mirrored: boolean;
  /** En metros, sobre la pieza CORTADA vista desde la cara mecanizada, origen en su esquina. */
  ops: MachiningOp[];
  /** Solo si la cara 2 tiene operaciones (tabiques); va reflejada respecto de la vista estándar. */
  face2?: { mirrored: boolean; ops: MachiningOp[] };
};

/** Roles cuya cara mecanizada es la opuesta a la que muestra el despiece. */
const MIRRORED_ROLES: readonly PanelRole[] = ['door', 'sideLeft', 'top'];

/** Roles que reciben la ranura de la trasera. */
const GROOVED_ROLES: readonly PanelRole[] = ['sideLeft', 'sideRight', 'top', 'bottom'];

/** Limpia el ruido de coma flotante: medidas a 0,1 mm (1e-4 m). */
function roundM(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

/** Alturas (m, desde el borde inferior de la puerta) de las cazoletas de una puerta de alto `h`. */
function cupHeightsM(h: number, endOffsetM: number): number[] {
  if (h < MIN_HINGE_DOOR_HEIGHT_M - 1e-9) return [];
  const n = hingeCount(h);
  const end = Math.min(endOffsetM, h / 4);
  return Array.from({ length: n }, (_, i) => end + (i * (h - 2 * end)) / (n - 1));
}

/** Lado de un vano: el panel vertical que lo cierra por la izquierda o por la derecha. */
type BaySide = 'left' | 'right';

/** Taladro en un panel vertical, en medidas del mueble. */
type BodyDrill = {
  /** Altura desde el piso del mueble. */
  heightM: number;
  /** Distancia desde el canto delantero terminado. */
  fromFrontM: number;
  diameterM: number;
  depthM: number;
};

/** Borde inferior (m, desde el piso) de un panel. */
function bottomOf(panel: PanelSpec): number {
  return panel.position[1] - panel.size[1] / 2;
}

/**
 * Taladros que el vano `index` pide en su panel del lado `side`: placas de las puertas con las
 * bisagras de ese lado, agujeros de las correderas de sus cajones con caja y soportes de sus baldas.
 */
function bayDrills(
  mod: FurnitureModule,
  catalog: FurnitureCatalog,
  index: number,
  side: BaySide,
): BodyDrill[] {
  const compartment = mod.compartments[index];
  const panels = new Map(buildFurniturePanels(mod, catalog).map((p) => [p.id, p]));
  const zones = mod.fronts?.[compartment.id] ?? [];
  const drills: BodyDrill[] = [];

  const hinge = moduleHingeDrilling(mod, catalog);
  if (hinge !== null) {
    zones.forEach((z, zi) => {
      if (z.kind !== 'door') return;
      const leaf = z.hinge === 'double' ? (side === 'left' ? 'l' : 'r') : undefined;
      const id = frontPanelId(compartment.id, zi, leaf);
      const door = panels.get(id);
      if (!door || doorHingeSide(mod, id) !== side) return;
      for (const cup of cupHeightsM(door.size[1], hinge.endOffsetM)) {
        for (const sign of [-1, 1]) {
          drills.push({
            heightM: bottomOf(door) + cup + (sign * hinge.plateHoleSpacingM) / 2,
            fromFrontM: hinge.plateSetbackM,
            diameterM: hinge.plateHoleDiameterM,
            depthM: hinge.plateHoleDepthM,
          });
        }
      }
    });
  }

  // La misma corredera con la que la geometría arma las cajas.
  const { slideFamily } = normalizeHardwareConfig(mod.hardwareConfig, catalog);
  const slide = resolveSlideDrilling(
    slideFamily === null ? null : slideForDepth(catalog, slideFamily, interiorDepth(mod)),
  );
  zones.forEach((z, zi) => {
    if (z.kind !== 'drawer') return;
    const box = panels.get(drawerPanelId(compartment.id, zi, 'side-l'));
    if (!box) return;
    for (const fromFrontM of slideHolesFromFrontM(box.size[2], slide)) {
      drills.push({
        heightM: bottomOf(box) + slide.axisHeightM,
        fromFrontM,
        diameterM: slide.holeDiameterM,
        depthM: slide.holeDepthM,
      });
    }
  });

  for (let b = 0; b < compartment.sections.length - 1; b++) {
    const shelf = panels.get(shelfPanelFullId(compartment.id, b));
    if (!shelf) continue;
    for (const fromFrontM of [SHELF_PIN.setbackM, interiorDepth(mod) - SHELF_PIN.setbackM]) {
      drills.push({
        heightM: bottomOf(shelf) - SHELF_PIN.belowM,
        fromFrontM,
        diameterM: SHELF_PIN.diameterM,
        depthM: SHELF_PIN.depthM,
      });
    }
  }

  return drills;
}

/**
 * Taladros de las dos caras de un panel vertical. Cara 1: la interior de los laterales y, en los
 * tabiques, la que mira al vano de la izquierda. Cara 2: solo tabiques, la del vano de la derecha.
 */
function panelDrills(
  mod: FurnitureModule,
  piece: CutPiece,
  catalog: FurnitureCatalog,
): { face1: BodyDrill[]; face2: BodyDrill[] } {
  const last = mod.compartments.length - 1;
  if (last >= 0 && piece.role === 'sideLeft') {
    return { face1: bayDrills(mod, catalog, 0, 'left'), face2: [] };
  }
  if (last >= 0 && piece.role === 'sideRight') {
    return { face1: bayDrills(mod, catalog, last, 'right'), face2: [] };
  }
  if (piece.role === 'divider') {
    // `separator-{n}` separa los vanos de índice n − 1 y n.
    const n = Number(piece.panelId.slice('separator-'.length));
    return {
      face1: bayDrills(mod, catalog, n - 1, 'right'),
      face2: bayDrills(mod, catalog, n, 'left'),
    };
  }
  return { face1: [], face2: [] };
}

/**
 * Mecanizados de una pieza del despiece: cazoletas en las puertas; placas de bisagra, correderas y
 * soportes de balda en laterales y tabiques; y ranura de la trasera en laterales, base y tapa.
 * X va de `A1` hacia `A2` (al revés si `mirrored`) e Y de `L1` hacia `L2`; en los paneles verticales
 * X es la altura.
 */
export function pieceMachining(
  mod: FurnitureModule,
  piece: CutPiece,
  catalog: FurnitureCatalog,
): PieceMachining {
  const mirrored = MIRRORED_ROLES.includes(piece.role);
  /** Lo que el tapacanto del lado le quita a la medida de corte. */
  const taken = (side: EdgeSide): number => {
    const ref = catalog.edges.find((e) => e.id === piece.edges[side]);
    return ref?.discount ? ref.thickness : 0;
  };
  const ops: MachiningOp[] = [];

  const h = piece.finishedWidthM;
  const hinge = moduleHingeDrilling(mod, catalog);
  if (piece.role === 'door' && hinge !== null) {
    const right = doorHingeSide(mod, piece.panelId) === 'right';
    const fromEdge = hinge.cupEdgeDistanceM - taken(right ? 'A2' : 'A1');
    const standardX = right ? piece.lengthM - fromEdge : fromEdge;
    const x = roundM(mirrored ? piece.lengthM - standardX : standardX);
    for (const cup of cupHeightsM(h, hinge.endOffsetM)) {
      const y = roundM(cup - taken('L1'));
      ops.push({ kind: 'drill', x, y, diameterM: hinge.cupDiameterM, depthM: hinge.cupDepthM });
    }
  }

  // Lo que hay debajo del panel: nada en los laterales y la base del mueble en los tabiques.
  const below = piece.role === 'divider' ? mod.thickness : 0;
  // En los tabiques, dos agujeros de caras opuestas no se pueden juntar.
  const maxDepth = piece.role === 'divider' ? mod.thickness / 2 - 0.001 : Infinity;
  const toOp = (d: BodyDrill, flip: boolean): MachiningOp => {
    const standardX = d.heightM - below - taken('A1');
    return {
      kind: 'drill',
      x: roundM(flip ? piece.lengthM - standardX : standardX),
      y: roundM(d.fromFrontM - taken('L1')),
      diameterM: d.diameterM,
      depthM: roundM(Math.min(d.depthM, maxDepth)),
    };
  };
  const drills = panelDrills(mod, piece, catalog);
  // Un herraje pegado al piso o al techo del mueble puede caer fuera del panel: se omite.
  const inside = (op: MachiningOp): boolean => op.x >= 0 && op.x <= piece.lengthM;
  ops.push(...drills.face1.map((d) => toOp(d, mirrored)).filter(inside));
  const face2 = drills.face2.map((d) => toOp(d, true)).filter(inside);

  const { back } = resolveConstruction(mod);
  if (back.type === 'grooved' && GROOVED_ROLES.includes(piece.role)) {
    // Ocupa todo el largo, así que el reflejo en X no la mueve.
    ops.push({
      kind: 'pocket',
      x: 0,
      y: roundM(piece.finishedWidthM - back.grooveOffset - back.thickness - taken('L1')),
      sizeX: piece.lengthM,
      sizeY: back.thickness,
      depthM: back.grooveDepth,
    });
  }

  const result: PieceMachining = { ref: `${piece.moduleId}:${piece.panelId}`, mirrored, ops };
  if (face2.length > 0) result.face2 = { mirrored: true, ops: face2 };
  return result;
}
