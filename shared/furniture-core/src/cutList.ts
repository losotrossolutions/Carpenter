import { resolveConstruction } from './construction';
import { frontPanelId, hingeCount } from './fronts';
import { buildFurniturePanels, type PanelRole, type PanelSpec } from './geometry';
import { resolveBoardMaterialId } from './materials';
import { resolvePanelEdges } from './edges';
import { EDGE_SIDES, type EdgeSide, type FurnitureCatalog, type FurnitureModule } from './types';

/** Merma de tapacanto por canto (m): sobrante para el recorte, se suma a los metros de cada lado. */
export const EDGE_WASTE_PER_EDGE_M = 0.03;

/**
 * Pieza del despiece (m). «Largo» es la medida paralela al frente aunque no sea la mayor:
 * laterales y tabiques, alto; base, tapa y baldas, ancho (X); trasera, ancho (X). «Ancho» es la
 * otra: fondo (Z) en todas salvo la trasera, que usa el alto (Y).
 */
export type CutPiece = {
  moduleId: string;
  /** Id fijo: panel-left, separator-1, shelf-b0-<cid>… */
  panelId: string;
  role: PanelRole;
  /** «Lateral I», «Tabique 1», «Balda»… */
  label: string;
  /** Largo de CORTE: el final menos el espesor de cada tapacanto A1/A2 con `discount`. */
  lengthM: number;
  /** Ancho de CORTE: el final menos el espesor de cada tapacanto L1/L2 con `discount`. */
  widthM: number;
  /** Largo de la pieza ya enchapada. */
  finishedLengthM: number;
  /** Ancho de la pieza ya enchapada. */
  finishedWidthM: number;
  /** Id de tapacanto por lado (null = sin canto). L1 = frontal, L2 = trasero; A1/A2 = extremos. */
  edges: Record<EdgeSide, string | null>;
  thicknessM: number;
  materialId: string;
  /** lengthM × widthM de corte (UNA cara): el tablero que se consume. */
  areaM2: number;
  /** Lado de la pieza paralelo a la veta; null si el material no tiene veta. */
  grain: 'length' | 'width' | null;
  /** Observaciones para el taller (ranuras). */
  notes?: string[];
};

/** Etiqueta legible de un panel (despiece, costo y UI). */
export function labelForPanel(p: PanelSpec): string {
  switch (p.role) {
    case 'sideLeft':
      return 'Lateral I';
    case 'sideRight':
      return 'Lateral D';
    case 'top':
      return 'Tapa';
    case 'bottom':
      return 'Base';
    case 'back':
      return 'Fondo';
    case 'divider': {
      const m = /^separator-(\d+)$/.exec(p.id);
      return m ? `Tabique ${m[1]}` : p.id;
    }
    case 'shelf':
      return 'Balda';
    case 'door':
      if (p.id.endsWith('-l')) return 'Puerta hoja I';
      if (p.id.endsWith('-r')) return 'Puerta hoja D';
      return 'Puerta';
    case 'drawerFront':
      return 'Frente de cajón';
    case 'drawerSide':
      return 'Lateral de cajón';
    case 'drawerBox':
      return p.id.endsWith('-back') ? 'Contrafrente' : 'Frente interior';
    case 'drawerBottom':
      return 'Fondo de cajón';
    default:
      return p.id;
  }
}

/** Limpia el ruido de coma flotante: medidas a 0,1 mm (1e-4 m). */
function roundM(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

/**
 * Ejes (espesor, largo, ancho) de `PanelSpec.size` según el rol. El largo es paralelo al frente:
 * laterales y tabiques [X, Y, Z]; tapas, baldas y fondo de cajón [Y, X, Z]; trasera, frentes y
 * frente y contrafrente de caja [Z, X, Y]; laterales de caja [X, Z, Y].
 */
function panelAxes(role: PanelRole): [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2] {
  switch (role) {
    case 'sideLeft':
    case 'sideRight':
    case 'divider':
      return [0, 1, 2];
    case 'drawerSide':
      // Espesor en X, largo en Z (el de la corredera) y ancho vertical (Y).
      return [0, 2, 1];
    case 'back':
    case 'door':
    case 'drawerFront':
    case 'drawerBox':
      // Espesor en Z, largo horizontal (X) y ancho vertical (Y).
      return [2, 0, 1];
    default:
      return [1, 0, 2];
  }
}

/** Milímetros con a lo sumo 1 decimal y coma decimal. */
function mmText(m: number): string {
  return String(Math.round(m * 1e4) / 10).replace('.', ',');
}

/** Lado de las bisagras de una puerta (`izquierdo` / `derecho`) según su id de pieza. */
function hingeSideText(mod: FurnitureModule, panelId: string): 'izquierdo' | 'derecho' {
  if (panelId.endsWith('-r')) return 'derecho';
  if (panelId.endsWith('-l')) return 'izquierdo';
  for (const c of mod.compartments) {
    const zones = mod.fronts?.[c.id] ?? [];
    const n = zones.findIndex((_, i) => frontPanelId(c.id, i) === panelId);
    if (n >= 0) return zones[n].hinge === 'right' ? 'derecho' : 'izquierdo';
  }
  return 'izquierdo';
}

/**
 * Despiece del mueble: una pieza por panel, sin los volúmenes de picking (`compartmentHit`).
 * Los ejes de espesor, largo y ancho dependen del rol (ver `CutPiece`). La medida de corte
 * descuenta el espesor de cada tapacanto con `discount`.
 */
export function buildCutList(mod: FurnitureModule, catalog: FurnitureCatalog): CutPiece[] {
  const pieces: CutPiece[] = [];
  const { back } = resolveConstruction(mod);
  const grooveNote = `Ranura trasera ${mmText(back.grooveDepth)} mm a ${mmText(back.grooveOffset)} mm del canto`;
  for (const p of buildFurniturePanels(mod, catalog)) {
    if (p.role === 'compartmentHit') continue;
    const [tAxis, lAxis, wAxis] = panelAxes(p.role);
    const thicknessM = roundM(p.size[tAxis]);
    const finishedLengthM = roundM(p.size[lAxis]);
    const finishedWidthM = roundM(p.size[wAxis]);
    const edges = resolvePanelEdges(mod, p, catalog);
    const taken = (side: EdgeSide): number => {
      const ref = catalog.edges.find((e) => e.id === edges[side]);
      return ref?.discount ? ref.thickness : 0;
    };
    const lengthM = Math.max(0, roundM(finishedLengthM - taken('A1') - taken('A2')));
    const widthM = Math.max(0, roundM(finishedWidthM - taken('L1') - taken('L2')));
    const grooved =
      back.type === 'grooved' &&
      (p.role === 'sideLeft' || p.role === 'sideRight' || p.role === 'top' || p.role === 'bottom');
    const notes = grooved ? [grooveNote] : [];
    if (p.role === 'door') {
      // Alto del frente = ancho de pieza (eje Y). La hoja -l bisagra a la izquierda y la -r a la derecha.
      const side = hingeSideText(mod, p.id);
      notes.push(
        `Perforación bisagra Ø35 mm a 22 mm del canto (×${hingeCount(finishedWidthM)}), lado ${side}`,
      );
    }
    const materialId = resolveBoardMaterialId(mod, p, catalog);
    const hasGrain = catalog.boards.find((b) => b.id === materialId)?.hasGrain ?? false;
    pieces.push({
      moduleId: mod.id,
      panelId: p.id,
      role: p.role,
      label: labelForPanel(p),
      lengthM,
      widthM,
      finishedLengthM,
      finishedWidthM,
      edges,
      thicknessM,
      materialId,
      // La veta corre a lo largo, salvo puertas y trasera: a lo ancho (vertical en el mueble).
      grain: !hasGrain ? null : p.role === 'door' || p.role === 'back' ? 'width' : 'length',
      // Se redondea a 1e-10 para que el backend, al pasarlo a Decimal, obtenga el mismo importe.
      areaM2: Math.round(lengthM * widthM * 1e10) / 1e10,
      ...(notes.length > 0 ? { notes } : {}),
    });
  }
  return pieces;
}

/** Largo del lado (m): L1/L2 corren a lo largo de la pieza; A1/A2, a lo ancho. */
function sideLengthM(piece: Pick<CutPiece, 'finishedLengthM' | 'finishedWidthM'>, side: EdgeSide) {
  return side === 'L1' || side === 'L2' ? piece.finishedLengthM : piece.finishedWidthM;
}

/**
 * Metros de tapacanto de una pieza agrupados por tapacanto: largo final de cada lado enchapado
 * más la merma por canto. Cada grupo se redondea a 0,1 mm.
 */
export function edgeBandingMetersById(
  piece: Pick<CutPiece, 'edges' | 'finishedLengthM' | 'finishedWidthM'>,
): Record<string, number> {
  const groups: Record<string, number> = {};
  for (const side of EDGE_SIDES) {
    const id = piece.edges[side];
    if (id === null) continue;
    groups[id] = (groups[id] ?? 0) + sideLengthM(piece, side) + EDGE_WASTE_PER_EDGE_M;
  }
  for (const id of Object.keys(groups)) groups[id] = roundM(groups[id]);
  return groups;
}

/** Metros totales de tapacanto de una pieza: la suma de los grupos de `edgeBandingMetersById`. */
export function edgeBandingMeters(
  piece: Pick<CutPiece, 'edges' | 'finishedLengthM' | 'finishedWidthM'>,
): number {
  return roundM(Object.values(edgeBandingMetersById(piece)).reduce((s, m) => s + m, 0));
}
