import { memo, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { buildCutLayout, DEFAULT_CUT_LAYOUT_SETTINGS } from '@core/cutLayout';
import { roundMoney } from '@core/cost';
import { resolveBoardMaterialId } from '@core/materials';
import type { FurnitureModule } from '@core/types';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import { formatArs } from '@/lib/formatMoney';
import { projectCutStock, sheetCountsText, sheetOriginText, sheetTrimM } from '@/lib/projectStock';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  modules: FurnitureModule[];
  className?: string;
};

const REASON_LABEL = { 'too-large': 'no entra', grain: 'no entra por la veta' } as const;

/** Plan de corte de un material: una placa por vez, con selector de material y de placa. */
export const BoardLayoutView = memo(function BoardLayoutView({ modules, className = '' }: Props) {
  /** Solo en fullscreen de placa: layout flex que llena el host. */
  const boardFullscreen = useAppStore((s) => s.fullscreenView === 'BOARD');
  const catalog = useAppStore(selectFurnitureCatalog);
  const project = useAppStore((s) => s.project);
  const selectedId = useAppStore((s) => s.sceneSelectedModuleId);

  const sawKerfM = project?.sawKerfM ?? DEFAULT_CUT_LAYOUT_SETTINGS.sawKerfM;
  const boardTrimM = project?.boardTrimM ?? DEFAULT_CUT_LAYOUT_SETTINGS.boardTrimM;
  const projectId = project?.id ?? null;

  const materials = useAppStore((s) => s.materials);
  const edgeBandings = useAppStore((s) => s.edgeBandings);
  const hardware = useAppStore((s) => s.hardware);
  const offcuts = useAppStore((s) => s.offcuts);
  const useStock = project?.useStock ?? false;
  const stockConsumption = project?.stockConsumption ?? null;

  const stock = useMemo(
    () =>
      projectCutStock(
        { useStock, stockConsumption },
        { materials, edgeBandings, hardware, offcuts },
      ),
    [useStock, stockConsumption, materials, edgeBandings, hardware, offcuts],
  );

  const layout = useMemo(
    () => buildCutLayout(modules, catalog, { sawKerfM, boardTrimM }, undefined, stock),
    [modules, catalog, sawKerfM, boardTrimM, stock],
  );

  /** Material del cuerpo resuelto del mueble seleccionado (si tiene grupo); si no, el primer grupo. */
  const defaultMaterialId = useMemo(() => {
    const mod = modules.find((m) => m.id === selectedId);
    const body = mod
      ? resolveBoardMaterialId(mod, { id: 'panel-left', role: 'sideLeft' }, catalog)
      : undefined;
    const group = layout.groups.find((g) => g.materialId === body) ?? layout.groups[0];
    return group?.materialId ?? '';
  }, [modules, selectedId, layout, catalog]);

  const [chosenMaterialId, setChosenMaterialId] = useState<string | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);

  const group =
    layout.groups.find((g) => g.materialId === chosenMaterialId) ??
    layout.groups.find((g) => g.materialId === defaultMaterialId) ??
    null;
  const board = group ? catalog.boards.find((b) => b.id === group.materialId) : undefined;
  const sheetCount = group?.sheets.length ?? 0;
  const sheet = group ? group.sheets[Math.min(sheetIdx, Math.max(0, sheetCount - 1))] : undefined;
  const currentSheetIdx = sheet ? sheet.index - 1 : 0;

  const rootClass = [
    'rounded-xl border border-surface-border bg-surface-card shadow-sm',
    boardFullscreen ? 'flex min-h-0 h-full flex-1 flex-col' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const selectClass =
    'rounded border border-surface-border bg-white px-1.5 py-0.5 text-xs text-ink';

  return (
    <div data-furniture-board-layout data-board-layout-view className={rootClass}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border px-3 py-2">
        <div className="min-w-0">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Plan de corte
          </h4>
          {group && board ? (
            <p className="text-[11px] text-ink-muted">
              {useStock ? (
                <>{sheetCountsText(group) || '0 placas'} · placa de </>
              ) : (
                <>
                  {sheetCount} {sheetCount === 1 ? 'placa' : 'placas'} de{' '}
                </>
              )}
              {(group.sheet.lengthM * 1000).toFixed(0)} × {(group.sheet.widthM * 1000).toFixed(0)} mm ·
              aprovechamiento {group.yieldPct.toFixed(1)} % ·{' '}
              {useStock ? 'placas nuevas' : 'placas enteras'}{' '}
              {formatArs(roundMoney(group.sheetsCost))}
            </p>
          ) : null}
        </div>
        {group ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-[11px] text-ink-muted">
              Material
              <select
                data-board-layout-material
                value={group.materialId}
                onChange={(e) => {
                  setChosenMaterialId(e.target.value);
                  setSheetIdx(0);
                }}
                className={selectClass}
              >
                {layout.groups.map((g) => (
                  <option key={g.materialId} value={g.materialId}>
                    {catalog.boards.find((b) => b.id === g.materialId)?.name ?? g.materialId}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-[11px] text-ink-muted">
              Placa
              <select
                data-board-layout-sheet
                value={currentSheetIdx}
                onChange={(e) => setSheetIdx(Number(e.target.value))}
                disabled={sheetCount === 0}
                className={selectClass}
              >
                {group.sheets.map((s) => (
                  <option key={s.index} value={s.index - 1}>
                    Placa {s.index} de {sheetCount}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}
      </div>

      {group ? (
        <span data-board-layout-sheets-count={sheetCount} className="hidden" />
      ) : null}

      {group && group.unplaced.length > 0 ? (
        <p className="border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
          {group.unplaced.length}{' '}
          {group.unplaced.length === 1 ? 'pieza no entra' : 'piezas no entran'} en la placa (
          {Array.from(new Set(group.unplaced.map((u) => REASON_LABEL[u.reason]))).join(', ')}).
        </p>
      ) : null}

      <div className={boardFullscreen ? 'flex min-h-0 flex-1 flex-col p-3' : 'p-3'}>
        {group && sheet ? (
          <>
            {useStock ? (
              <p data-board-layout-source className="mb-1 text-[11px] font-medium text-ink">
                {sheetOriginText(sheet)}
              </p>
            ) : null}
            <SheetDrawing
              lengthM={sheet.board.lengthM}
              widthM={sheet.board.widthM}
              trimM={sheetTrimM(sheet, layout.settings.boardTrimM)}
              sheet={sheet}
              pieceNumbers={group.pieceNumbers}
              color={board?.color ?? '#c4b8a8'}
              grainAlongX={group.hasGrain}
              fullscreen={boardFullscreen}
            />
          </>
        ) : (
          <p className="py-8 text-center text-xs text-ink-muted">
            {modules.length === 0
              ? 'Agregá un mueble para ver el plan de corte.'
              : 'Ninguna pieza entra en una placa.'}
          </p>
        )}
      </div>

      {projectId ? (
        <div className="border-t border-surface-border px-3 py-2 text-right">
          <Link
            to={`/project/${projectId}/corte`}
            className="text-xs font-medium text-accent hover:text-accent-hover"
          >
            Ver plan de corte completo
          </Link>
        </div>
      ) : null}
    </div>
  );
});

type DrawingProps = {
  lengthM: number;
  widthM: number;
  trimM: number;
  sheet: {
    placements: { ref: string; x: number; y: number; sizeX: number; sizeY: number }[];
    remnants: { x: number; y: number; sizeX: number; sizeY: number }[];
  };
  pieceNumbers: Record<string, number>;
  color: string;
  grainAlongX: boolean;
  fullscreen: boolean;
};

/** Dibujo compacto de una placa a escala (m). El origen del motor es abajo a la izquierda. */
function SheetDrawing({
  lengthM,
  widthM,
  trimM,
  sheet,
  pieceNumbers,
  color,
  grainAlongX,
  fullscreen,
}: DrawingProps) {
  const pad = Math.max(0.02, Math.min(lengthM, widthM) * 0.02);
  const fs = Math.max(0.03, Math.min(lengthM, widthM) * 0.03);
  /** Pasa del eje Y del motor (hacia arriba) al del SVG (hacia abajo). */
  const flipY = (y: number, size: number) => widthM - y - size;
  const stroke = Math.max(0.002, Math.min(lengthM, widthM) * 0.001);
  return (
    <svg
      viewBox={`${-pad} ${-pad} ${lengthM + 2 * pad} ${widthM + 2 * pad}`}
      className={
        fullscreen
          ? 'min-h-0 h-full w-full max-h-none flex-1 rounded-lg border border-surface-border bg-surface'
          : 'h-auto max-h-[min(420px,50vh)] w-full rounded-lg border border-surface-border bg-surface'
      }
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <pattern
          id="board-layout-remnant"
          width={0.04}
          height={0.04}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1={0} y1={0} x2={0} y2={0.04} stroke="#a8a29e" strokeWidth={0.006} />
        </pattern>
      </defs>
      <rect
        x={0}
        y={0}
        width={lengthM}
        height={widthM}
        fill="#e7e5e4"
        stroke="#44403c"
        strokeWidth={stroke}
      />
      <rect
        x={trimM}
        y={trimM}
        width={Math.max(0, lengthM - 2 * trimM)}
        height={Math.max(0, widthM - 2 * trimM)}
        fill="#faf7f2"
      />
      {sheet.remnants.map((r, i) => (
        <rect
          key={`r${i}`}
          x={r.x}
          y={flipY(r.y, r.sizeY)}
          width={r.sizeX}
          height={r.sizeY}
          fill="url(#board-layout-remnant)"
          stroke="#a8a29e"
          strokeWidth={stroke}
        />
      ))}
      {sheet.placements.map((p) => {
        const n = pieceNumbers[p.ref];
        const size = Math.max(fs, Math.min(p.sizeX, p.sizeY) * 0.35);
        return (
          <g key={p.ref}>
            <rect
              x={p.x}
              y={flipY(p.y, p.sizeY)}
              width={p.sizeX}
              height={p.sizeY}
              fill={color}
              fillOpacity={0.9}
              stroke="#292524"
              strokeWidth={stroke}
            />
            {n !== undefined ? (
              <text
                x={p.x + p.sizeX / 2}
                y={flipY(p.y, p.sizeY) + p.sizeY / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={Math.min(size, 0.08)}
                fill="#1c1917"
                style={{ pointerEvents: 'none' }}
              >
                {n}
              </text>
            ) : null}
          </g>
        );
      })}
      {grainAlongX ? (
        <text x={lengthM - 0.01} y={widthM - 0.01} textAnchor="end" fontSize={fs} fill="#57534e">
          veta →
        </text>
      ) : null}
    </svg>
  );
}
