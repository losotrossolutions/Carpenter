import { resolveConstruction } from './construction';
import type { CutPiece } from './cutList';
import { doorHingeSide, hingeCount } from './fronts';
import type { PanelRole } from './geometry';
import type { EdgeSide, FurnitureCatalog, FurnitureModule } from './types';

/** Cazoleta de bisagra. Las distancias son desde el canto terminado. */
export const HINGE_CUP = {
  diameterM: 0.035,
  depthM: 0.013,
  /** Del canto de las bisagras al centro de la cazoleta. */
  edgeDistanceM: 0.022,
  /** De los extremos (arriba y abajo) a la primera y la última cazoleta. */
  endOffsetM: 0.1,
  /** Puertas más bajas no llevan cazoletas (y `furnitureWarnings` avisa). */
  minDoorHeightM: 0.1,
};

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
};

/** Roles cuya cara mecanizada es la opuesta a la que muestra el despiece. */
const MIRRORED_ROLES: readonly PanelRole[] = ['door', 'sideLeft', 'top'];

/** Roles que reciben la ranura de la trasera. */
const GROOVED_ROLES: readonly PanelRole[] = ['sideLeft', 'sideRight', 'top', 'bottom'];

/** Limpia el ruido de coma flotante: medidas a 0,1 mm (1e-4 m). */
function roundM(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

/**
 * Mecanizados de una pieza del despiece: cazoletas en las puertas y ranura de la trasera en
 * laterales, base y tapa. X va de `A1` hacia `A2` (al revés si `mirrored`) e Y de `L1` hacia `L2`.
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
  if (piece.role === 'door' && h >= HINGE_CUP.minDoorHeightM - 1e-9) {
    const n = hingeCount(h);
    const end = Math.min(HINGE_CUP.endOffsetM, h / 4);
    const right = doorHingeSide(mod, piece.panelId) === 'right';
    const fromEdge = HINGE_CUP.edgeDistanceM - taken(right ? 'A2' : 'A1');
    const standardX = right ? piece.lengthM - fromEdge : fromEdge;
    const x = roundM(mirrored ? piece.lengthM - standardX : standardX);
    for (let i = 0; i < n; i++) {
      const y = roundM(end + (i * (h - 2 * end)) / (n - 1) - taken('L1'));
      ops.push({ kind: 'drill', x, y, diameterM: HINGE_CUP.diameterM, depthM: HINGE_CUP.depthM });
    }
  }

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

  return { ref: `${piece.moduleId}:${piece.panelId}`, mirrored, ops };
}
