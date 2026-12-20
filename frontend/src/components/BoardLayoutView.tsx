import { memo, useMemo, useState } from 'react';
import { computeBoardLayout, type BoardSpec, type FlatPiece } from '@/lib/boardOptimization';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import type { FurnitureModule } from '@core/types';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  modules: FurnitureModule[];
  board: BoardSpec;
  className?: string;
};

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export const BoardLayoutView = memo(function BoardLayoutView({ modules, board, className = '' }: Props) {
  /** Solo en fullscreen de placa: layout flex que llena el host; fuera de fullscreen el grid del editor necesita medidas “normales”. */
  const boardFullscreen = useAppStore((s) => s.fullscreenView === 'BOARD');
  // Por defecto solo piezas del espesor del tablero: la trasera de 3 mm no se corta de ese tablero.
  const [filterByThickness, setFilterByThickness] = useState(true);
  const catalog = useAppStore(selectFurnitureCatalog);
  const pieceColor = (materialId: string): string =>
    catalog.boards.find((m) => m.id === materialId)?.color ?? '#c4b8a8';

  const { pieces, layout } = useMemo(
    () =>
      computeBoardLayout(modules, catalog, board, {
        filterByBoardThickness: filterByThickness,
      }),
    [modules, catalog, board.width, board.height, board.thickness, filterByThickness],
  );

  const pieceById = useMemo(() => {
    const m = new Map<string, FlatPiece>();
    for (const p of pieces) m.set(p.id, p);
    return m;
  }, [pieces]);

  const patternId = useMemo(
    () => `waste-hatch-${hashString(`${board.width}-${board.height}`)}`,
    [board.width, board.height],
  );

  const pad = Math.max(0.02, Math.min(board.width, board.height) * 0.02);
  const vbW = board.width + 2 * pad;
  const vbH = board.height + 2 * pad;

  const wastePct = layout.boardArea > 0 ? (layout.wasteArea / layout.boardArea) * 100 : 0;
  const usedPct = 100 - wastePct;

  const rootClass = [
    'rounded-xl border border-stone-300/80 bg-white shadow-sm',
    boardFullscreen ? 'flex min-h-0 h-full flex-1 flex-col' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div data-furniture-board-layout className={rootClass}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-3 py-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-stone-600">
            Placa · nesting (MVP)
          </h4>
          <p className="text-[10px] text-stone-500">
            Tablero {board.width.toFixed(2)} × {board.height.toFixed(2)} m · {pieces.length} piezas ·{' '}
            {usedPct.toFixed(1)}% uso · desperdicio {wastePct.toFixed(1)}%
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[10px] text-stone-600">
          <input
            type="checkbox"
            checked={filterByThickness}
            onChange={(e) => setFilterByThickness(e.target.checked)}
            className="rounded border-stone-300"
          />
          Solo espesor ≈ tablero ({(board.thickness * 1000).toFixed(0)} mm)
        </label>
      </div>

      {layout.unplacedPieceIds.length > 0 ? (
        <p className="border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
          No caben en una placa: {layout.unplacedPieceIds.length} pieza(s). Amplía tablero o divide en más
          chapas (próximas versiones).
        </p>
      ) : null}

      <div className={boardFullscreen ? 'flex min-h-0 flex-1 flex-col p-3' : 'p-3'}>
        <svg
          viewBox={`${-pad} ${-pad} ${vbW} ${vbH}`}
          className={
            boardFullscreen
              ? 'min-h-0 h-full w-full max-h-none flex-1 rounded-lg border border-stone-200 bg-stone-100'
              : 'h-auto max-h-[min(420px,50vh)] w-full rounded-lg border border-stone-200 bg-stone-100'
          }
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <pattern
              id={patternId}
              width={0.04}
              height={0.04}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line x1={0} y1={0} x2={0} y2={0.04} stroke="#d6d3d1" strokeWidth={0.008} />
            </pattern>
          </defs>
          <rect
            x={0}
            y={0}
            width={board.width}
            height={board.height}
            fill="#faf7f2"
            stroke="#44403c"
            strokeWidth={Math.max(0.002, Math.min(board.width, board.height) * 0.001)}
          />
          <rect x={0} y={0} width={board.width} height={board.height} fill={`url(#${patternId})`} opacity={0.4} />
          {layout.placedPieces.map((pl) => {
            const fp = pieceById.get(pl.pieceId);
            const fill = fp ? pieceColor(fp.materialId) : '#94a3b8';
            const short = pl.pieceId.includes(':') ? pl.pieceId.split(':').slice(-2).join(':') : pl.pieceId;
            const fs = Math.max(0.028, Math.min(pl.width, pl.height) * 0.12);
            return (
              <g key={pl.pieceId}>
                <rect
                  x={pl.x}
                  y={pl.y}
                  width={pl.width}
                  height={pl.height}
                  fill={fill}
                  fillOpacity={0.92}
                  stroke="#292524"
                  strokeWidth={Math.max(0.001, Math.min(pl.width, pl.height) * 0.004)}
                />
                <text
                  x={pl.x + pl.width / 2}
                  y={pl.y + pl.height / 2}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={fs}
                  fontFamily="ui-monospace, monospace"
                  fill="#1c1917"
                  style={{ pointerEvents: 'none' }}
                >
                  {short.length > 18 ? `${short.slice(0, 16)}…` : short}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
});
