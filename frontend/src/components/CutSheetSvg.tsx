import type { Sheet, SheetSpec } from '@core/cutLayout';
import { sizeMmText } from '@/lib/cutLayoutBudget';

type Props = {
  sheet: Sheet;
  sheetSpec: SheetSpec;
  /** Refilado (m) de cada borde. */
  trimM: number;
  /** Número de cada pieza por `ref`. */
  pieceNumbers: Record<string, number>;
  /** Medidas de corte (m) por `ref`, para rotular la medida dentro de la pieza. */
  pieceSizes: Record<string, { lengthM: number; widthM: number }>;
  hasGrain: boolean;
  /** Id único del patrón de rayado dentro de la página. */
  patternId: string;
};

/** Margen inferior (mm) para la flecha de la veta. */
const GRAIN_ROW_MM = 110;
const CHAR_W = 0.58;

/**
 * Plano de una placa a escala (1 unidad = 1 mm). X de la placa va hacia la derecha e Y hacia
 * arriba; como en SVG Y baja, se invierte al dibujar.
 */
export function CutSheetSvg({
  sheet,
  sheetSpec,
  trimM,
  pieceNumbers,
  pieceSizes,
  hasGrain,
  patternId,
}: Props) {
  const L = sheetSpec.lengthM * 1000;
  const W = sheetSpec.widthM * 1000;
  const trim = trimM * 1000;
  const flipY = (y: number, size: number) => W - y * 1000 - size * 1000;
  const height = W + (hasGrain ? GRAIN_ROW_MM : 0);

  return (
    <svg
      viewBox={`0 0 ${L} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      className="cutsheet-svg w-full"
      role="img"
      aria-label={`Plano de la placa ${sheet.index}`}
      data-cutsheet-svg
    >
      <defs>
        <pattern
          id={patternId}
          width="30"
          height="30"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="30" stroke="#9ca3af" strokeWidth="6" />
        </pattern>
      </defs>

      {/* Placa entera; el refilado queda como franja sombreada entre el contorno y el área útil. */}
      <rect x={0} y={0} width={L} height={W} fill="#e5e7eb" stroke="#111827" strokeWidth={4} />
      <rect
        x={trim}
        y={trim}
        width={Math.max(L - 2 * trim, 0)}
        height={Math.max(W - 2 * trim, 0)}
        fill="#ffffff"
        data-cutsheet-usable
      />

      {sheet.remnants.map((r, i) => {
        const w = r.sizeX * 1000;
        const h = r.sizeY * 1000;
        const label = sizeMmText(r.sizeX, r.sizeY);
        const fs = 42;
        const fits = w >= label.length * fs * CHAR_W + 20 && h >= fs * 1.6;
        return (
          <g key={`r${i}`} data-remnant>
            <rect
              x={r.x * 1000}
              y={flipY(r.y, r.sizeY)}
              width={w}
              height={h}
              fill={`url(#${patternId})`}
              stroke="#9ca3af"
              strokeWidth={2}
              strokeDasharray="12 8"
            />
            {fits ? (
              <text
                x={r.x * 1000 + w / 2}
                y={flipY(r.y, r.sizeY) + h / 2}
                fontSize={fs}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#374151"
                stroke="#ffffff"
                strokeWidth={8}
                paintOrder="stroke"
              >
                {label}
              </text>
            ) : null}
          </g>
        );
      })}

      {sheet.placements.map((p) => {
        const w = p.sizeX * 1000;
        const h = p.sizeY * 1000;
        const x = p.x * 1000;
        const y = flipY(p.y, p.sizeY);
        const cx = x + w / 2;
        const cy = y + h / 2;
        const number = pieceNumbers[p.ref];
        const size = pieceSizes[p.ref];
        const label = size ? sizeMmText(size.lengthM, size.widthM) : '';
        const numFs = Math.max(Math.min(80, Math.min(w, h) * 0.5), 14);
        const sizeFs = 42;
        const textW = label.length * sizeFs * CHAR_W + 20;
        const horizontalFits = w >= textW && h >= numFs + sizeFs * 1.6;
        const rotatedFits = !horizontalFits && h >= textW && w >= numFs + sizeFs * 1.6;
        return (
          <g key={p.ref} data-placement>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              fill="#dbeafe"
              stroke="#1e3a8a"
              strokeWidth={3}
            />
            <text
              x={cx}
              y={horizontalFits ? cy - sizeFs * 0.5 : rotatedFits ? cy : cy}
              fontSize={numFs}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#111827"
              data-piece-number={number}
              transform={rotatedFits ? `rotate(-90 ${cx} ${cy})` : undefined}
            >
              {number}
            </text>
            {horizontalFits && label ? (
              <text
                x={cx}
                y={cy + numFs * 0.6 + sizeFs * 0.4}
                fontSize={sizeFs}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#1f2937"
              >
                {label}
              </text>
            ) : null}
            {rotatedFits && label ? (
              <text
                x={cx + numFs * 0.6 + sizeFs * 0.4}
                y={cy}
                fontSize={sizeFs}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#1f2937"
                transform={`rotate(-90 ${cx + numFs * 0.6 + sizeFs * 0.4} ${cy})`}
              >
                {label}
              </text>
            ) : null}
          </g>
        );
      })}

      {hasGrain ? (
        <g data-grain-arrow>
          <line
            x1={trim}
            y1={W + GRAIN_ROW_MM / 2}
            x2={trim + 500}
            y2={W + GRAIN_ROW_MM / 2}
            stroke="#111827"
            strokeWidth={5}
          />
          <polygon
            points={`${trim + 500},${W + GRAIN_ROW_MM / 2} ${trim + 460},${W + GRAIN_ROW_MM / 2 - 18} ${trim + 460},${W + GRAIN_ROW_MM / 2 + 18}`}
            fill="#111827"
          />
          <text
            x={trim + 530}
            y={W + GRAIN_ROW_MM / 2}
            fontSize={50}
            dominantBaseline="middle"
            fill="#111827"
          >
            veta
          </text>
        </g>
      ) : null}
    </svg>
  );
}
