import type { CutPiece } from './cutList';
import type { CutLayoutGroup, Placement, Sheet } from './cutLayout';
import type { MachiningOp, PieceMachining } from './machining';

/** Alto de los rótulos y su distancia a la esquina de la pieza (m). */
const TEXT_HEIGHT_M = 0.01;
const TEXT_MARGIN_M = 0.01;

/** Punto en metros. */
type Point = { x: number; y: number };

type Shape =
  | { kind: 'polyline'; layer: string; points: Point[] }
  | { kind: 'circle'; layer: string; center: Point; radiusM: number }
  | { kind: 'text'; layer: string; at: Point; text: string };

/** Pasa un punto de la pieza a las coordenadas del archivo. */
type Transform = (p: Point) => Point;

/** Milímetros a 0,1 mm, con punto decimal. */
function mm(m: number): string {
  return String(Math.round(m * 1e4) / 10);
}

/** Número de una capa: en mm y con `p` como coma decimal. */
function layerNumber(m: number): string {
  return mm(m).replace('.', 'p');
}

/** El DXF es ASCII: los rótulos van sin tildes. */
function asciiText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '?');
}

function rectangle(x: number, y: number, sizeX: number, sizeY: number): Point[] {
  return [
    { x, y },
    { x: x + sizeX, y },
    { x: x + sizeX, y: y + sizeY },
    { x, y: y + sizeY },
  ];
}

function opShape(op: MachiningOp, place: Transform): Shape {
  if (op.kind === 'drill') {
    return {
      kind: 'circle',
      layer: `TALADRO_D${layerNumber(op.diameterM)}_P${layerNumber(op.depthM)}`,
      center: place(op),
      radiusM: op.diameterM / 2,
    };
  }
  return {
    kind: 'polyline',
    // La ranura corre a lo largo de la pieza: su ancho es `sizeY`.
    layer: `RANURA_A${layerNumber(op.sizeY)}_P${layerNumber(op.depthM)}`,
    points: rectangle(op.x, op.y, op.sizeX, op.sizeY).map(place),
  };
}

/** Pares código y valor de un punto (grupos 10, 20 y 30). */
function pointGroups(p: Point): (string | number)[] {
  return [10, mm(p.x), 20, mm(p.y), 30, 0];
}

function shapeGroups(shape: Shape): (string | number)[] {
  const { layer } = shape;
  switch (shape.kind) {
    case 'polyline':
      return [
        ...[0, 'POLYLINE', 8, layer, 66, 1],
        ...pointGroups({ x: 0, y: 0 }),
        ...[70, 1],
        ...shape.points.flatMap((p) => [0, 'VERTEX', 8, layer, ...pointGroups(p)]),
        ...[0, 'SEQEND', 8, layer],
      ];
    case 'circle':
      return [0, 'CIRCLE', 8, layer, ...pointGroups(shape.center), 40, mm(shape.radiusM)];
    case 'text':
      return [
        ...[0, 'TEXT', 8, layer],
        ...pointGroups(shape.at),
        ...[40, mm(TEXT_HEIGHT_M), 1, asciiText(shape.text)],
      ];
  }
}

/** Documento R12 (AC1009) en mm: encabezado, tabla de capas usadas y entidades; CRLF. */
function toDxf(shapes: readonly Shape[]): string {
  const layers = [...new Set(shapes.map((s) => s.layer))];
  const groups: (string | number)[] = [
    ...[0, 'SECTION', 2, 'HEADER'],
    ...[9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4],
    ...[0, 'ENDSEC'],
    ...[0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, layers.length],
    ...layers.flatMap((name) => [0, 'LAYER', 2, name, 70, 0, 62, 7, 6, 'CONTINUOUS']),
    ...[0, 'ENDTAB', 0, 'ENDSEC'],
    ...[0, 'SECTION', 2, 'ENTITIES'],
    ...shapes.flatMap(shapeGroups),
    ...[0, 'ENDSEC', 0, 'EOF'],
  ];
  return `${groups.join('\r\n')}\r\n`;
}

/**
 * Una pieza en su propio origen, vista desde la cara mecanizada. La cara 2 (solo tabiques) lleva el
 * mismo contorno, sus propias operaciones y «cara 2» en el rótulo.
 */
export function pieceToDxf(
  piece: CutPiece,
  machining: PieceMachining,
  code: string,
  face: 1 | 2 = 1,
): string {
  const same: Transform = (p) => p;
  const ops = face === 2 ? (machining.face2?.ops ?? []) : machining.ops;
  return toDxf([
    { kind: 'polyline', layer: 'CONTORNO', points: rectangle(0, 0, piece.lengthM, piece.widthM) },
    ...ops.map((op) => opShape(op, same)),
    {
      kind: 'text',
      layer: 'TEXTO',
      at: { x: TEXT_MARGIN_M, y: TEXT_MARGIN_M },
      text: `${code} ${piece.label}${face === 2 ? ' cara 2' : ''}`,
    },
  ]);
}

/** Ubica la pieza en la placa: sin rotar se traslada; rotada, además gira +90°. */
function placementTransform({ x, y, sizeX, rotated }: Placement): Transform {
  return rotated ? (p) => ({ x: x + sizeX - p.y, y: y + p.x }) : (p) => ({ x: x + p.x, y: y + p.y });
}

/** Una placa del plan con sus piezas en su posición, con origen en la esquina de la placa. */
export function sheetToDxf(
  group: CutLayoutGroup,
  sheet: Sheet,
  machiningByRef: Record<string, PieceMachining>,
  codesByRef: Record<string, string>,
): string {
  const shapes: Shape[] = [
    {
      kind: 'polyline',
      layer: 'PLACA',
      points: rectangle(0, 0, group.sheet.lengthM, group.sheet.widthM),
    },
  ];
  for (const placement of sheet.placements) {
    const { ref, x, y, sizeX, sizeY } = placement;
    const place = placementTransform(placement);
    shapes.push({ kind: 'polyline', layer: 'CONTORNO', points: rectangle(x, y, sizeX, sizeY) });
    for (const op of machiningByRef[ref]?.ops ?? []) shapes.push(opShape(op, place));
    shapes.push({
      kind: 'text',
      layer: 'TEXTO',
      at: { x: x + TEXT_MARGIN_M, y: y + TEXT_MARGIN_M },
      text: codesByRef[ref] ?? '',
    });
  }
  return toDxf(shapes);
}
