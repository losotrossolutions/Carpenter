import { formatMm } from '@core/cutListCsv';
import { LABEL_FORMATS, shortLabelNotes, type LabelFormatId, type PieceLabel } from '@core/labels';
import type { EdgeSide } from '@core/types';

const SIDES: EdgeSide[] = ['L1', 'L2', 'A1', 'A2'];

/** Caja del dibujo y lado máximo del rectángulo, en unidades del SVG. */
const BOX = { width: 100, height: 76 };
const RECT_MAX = { width: 88, height: 64 };
/** Un lado muy corto se agranda para que se distingan sus cantos. */
const RECT_MIN = 24;

/** Pieza con sus cantos en trazo grueso (`L1` abajo, `A1` a la izquierda) y la flecha de la veta. */
function PieceDrawing({ label }: { label: PieceLabel }) {
  const scale = Math.min(RECT_MAX.width / label.lengthM, RECT_MAX.height / label.widthM);
  const w = Math.max(RECT_MIN, label.lengthM * scale);
  const h = Math.max(RECT_MIN, label.widthM * scale);
  const x = (BOX.width - w) / 2;
  const y = (BOX.height - h) / 2;
  const cx = BOX.width / 2;
  const cy = BOX.height / 2;
  const lines: Record<EdgeSide, [number, number, number, number]> = {
    L1: [x, y + h, x + w, y + h],
    L2: [x, y, x + w, y],
    A1: [x, y, x, y + h],
    A2: [x + w, y, x + w, y + h],
  };
  const horizontal = label.grain === 'length';
  const half = (horizontal ? w : h) * 0.3;
  return (
    <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} className="h-full w-full" aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#000" strokeWidth={1} />
      {SIDES.filter((side) => label.edges[side] !== null).map((side) => {
        const [x1, y1, x2, y2] = lines[side];
        return (
          <line
            key={side}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#000"
            strokeWidth={6}
            strokeLinecap="square"
          />
        );
      })}
      {label.grain ? (
        <g transform={`translate(${cx} ${cy}) rotate(${horizontal ? 0 : -90})`}>
          <path
            d={`M ${-half} 0 H ${half} M ${half - 6} -4 L ${half} 0 L ${half - 6} 4`}
            fill="none"
            stroke="#000"
            strokeWidth={1.5}
          />
        </g>
      ) : null}
    </svg>
  );
}

type Props = { label: PieceLabel; format: LabelFormatId };

/** Una etiqueta a tamaño real; el rollo, con más lugar, lleva el texto completo. */
export function PieceLabelView({ label, format }: Props) {
  const { widthMm, heightMm } = LABEL_FORMATS[format];
  const roll = format === 'roll-100x50';
  const cut = `${formatMm(label.lengthM)} × ${formatMm(label.widthM)}`;
  const finished = `${formatMm(label.finishedLengthM)} × ${formatMm(label.finishedWidthM)}`;
  const notes = roll ? label.notes : shortLabelNotes(label.notes);
  const edgeNames = SIDES.flatMap((side) => {
    const edge = label.edges[side];
    return edge ? [`${side} ${edge.name}`] : [];
  });

  return (
    <div
      className="flex flex-col overflow-hidden bg-white leading-tight text-black"
      style={{
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
        padding: '2mm 3mm',
        boxSizing: 'border-box',
      }}
      data-piece-label={label.code}
    >
      <div className="flex items-baseline justify-between gap-1">
        <span className="font-bold leading-none" style={{ fontSize: roll ? '20pt' : '15pt' }}>
          {label.code}
        </span>
        <span style={{ fontSize: '7pt' }}>
          {label.sheetIndex === null
            ? 'Sin placa'
            : `Placa ${label.sheetIndex}${label.sheetKind === 'offcut' ? ' R' : ''} de ${label.sheetCount}`}
        </span>
      </div>
      <div className="flex font-semibold" style={{ fontSize: roll ? '9pt' : '7.5pt' }}>
        <span className="min-w-0 truncate">{label.moduleName}</span>
        <span className="shrink-0 whitespace-pre"> · {label.label}</span>
      </div>
      <div className="flex min-h-0 flex-1 gap-1">
        <div className="min-w-0 flex-1">
          <div className="font-bold" style={{ fontSize: roll ? '14pt' : '11pt' }}>
            {cut}
          </div>
          {finished !== cut ? <div style={{ fontSize: '6.5pt' }}>final {finished}</div> : null}
          <div className="truncate" style={{ fontSize: '6.5pt' }}>
            {label.materialName} · {formatMm(label.thicknessM)} mm
          </div>
          {notes.map((note, i) => (
            <div key={i} style={{ fontSize: roll ? '6.5pt' : '6pt' }}>
              {note}
            </div>
          ))}
          {roll && edgeNames.length > 0 ? (
            <div style={{ fontSize: '6.5pt' }}>Cantos: {edgeNames.join(' · ')}</div>
          ) : null}
        </div>
        <div className="shrink-0 self-center" style={{ width: roll ? '24mm' : '17mm' }}>
          <PieceDrawing label={label} />
        </div>
      </div>
    </div>
  );
}
