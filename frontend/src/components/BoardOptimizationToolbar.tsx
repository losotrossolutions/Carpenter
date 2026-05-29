import { useCallback, useEffect, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';

const DEFAULT_DIMS = { width: '2.8', height: '2.07', thickness: '19' };

export function BoardOptimizationToolbar() {
  const boardProjectMode = useAppStore((s) => s.boardProjectMode);
  const boardSpec = useAppStore((s) => s.boardSpec);
  const showBoardOptimizationView = useAppStore((s) => s.showBoardOptimizationView);
  const setBoardProjectMode = useAppStore((s) => s.setBoardProjectMode);
  const setBoardSpec = useAppStore((s) => s.setBoardSpec);
  const setShowBoardOptimizationView = useAppStore((s) => s.setShowBoardOptimizationView);

  const [w, setW] = useState(() => String(boardSpec.width));
  const [h, setH] = useState(() => String(boardSpec.height));
  const [tMm, setTMm] = useState(() => String(Math.round(boardSpec.thickness * 1000)));

  useEffect(() => {
    setW(String(boardSpec.width));
    setH(String(boardSpec.height));
    setTMm(String(Math.round(boardSpec.thickness * 1000)));
  }, [boardSpec.width, boardSpec.height, boardSpec.thickness]);

  const applyBoardDims = useCallback(() => {
    const width = Number.parseFloat(w.replace(',', '.'));
    const height = Number.parseFloat(h.replace(',', '.'));
    const mm = Number.parseFloat(tMm.replace(',', '.'));
    if (![width, height, mm].every((n) => Number.isFinite(n) && n > 0)) return;
    setBoardSpec({
      width: Math.max(0.1, width),
      height: Math.max(0.1, height),
      thickness: Math.max(0.003, mm / 1000),
    });
  }, [w, h, tMm, setBoardSpec]);

  return (
    <div
      data-board-optimization-toolbar
      className="mb-4 rounded-xl border border-stone-300/80 bg-white p-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-600">
          Proyecto
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setBoardProjectMode('free')}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              boardProjectMode === 'free'
                ? 'border-stone-800 bg-stone-800 text-white'
                : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
            }`}
          >
            Libre
          </button>
          <button
            type="button"
            onClick={() => setBoardProjectMode('board_optimized')}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              boardProjectMode === 'board_optimized'
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
            }`}
          >
            Optimización placa
          </button>
        </div>

        {boardProjectMode === 'board_optimized' ? (
          <>
            <div className="flex flex-wrap items-end gap-2 border-l border-stone-200 pl-3">
              <label className="flex flex-col gap-0.5 text-[10px] text-stone-600">
                Ancho placa (m)
                <input
                  value={w}
                  onChange={(e) => setW(e.target.value)}
                  className="w-20 rounded border border-stone-200 px-1.5 py-0.5 font-mono text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[10px] text-stone-600">
                Alto placa (m)
                <input
                  value={h}
                  onChange={(e) => setH(e.target.value)}
                  className="w-20 rounded border border-stone-200 px-1.5 py-0.5 font-mono text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[10px] text-stone-600">
                Espesor (mm)
                <input
                  value={tMm}
                  onChange={(e) => setTMm(e.target.value)}
                  className="w-16 rounded border border-stone-200 px-1.5 py-0.5 font-mono text-xs"
                />
              </label>
              <button
                type="button"
                onClick={applyBoardDims}
                className="rounded-md border border-stone-300 bg-white px-2 py-1 text-[10px] font-medium text-stone-800 hover:bg-stone-50"
              >
                Aplicar tablero
              </button>
              <button
                type="button"
                onClick={() => {
                  setW(DEFAULT_DIMS.width);
                  setH(DEFAULT_DIMS.height);
                  setTMm(DEFAULT_DIMS.thickness);
                  setBoardSpec({
                    width: Number.parseFloat(DEFAULT_DIMS.width),
                    height: Number.parseFloat(DEFAULT_DIMS.height),
                    thickness: Number.parseFloat(DEFAULT_DIMS.thickness) / 1000,
                  });
                }}
                className="text-[10px] text-stone-500 underline"
              >
                2800×2070×19
              </button>
            </div>

            <label className="ml-auto flex cursor-pointer items-center gap-2 border-l border-stone-200 pl-3 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={showBoardOptimizationView}
                onChange={(e) => setShowBoardOptimizationView(e.target.checked)}
                className="rounded border-stone-300"
              />
              Ver optimización de placa
            </label>
          </>
        ) : null}
      </div>
      {boardProjectMode === 'board_optimized' ? (
        <p className="mt-2 text-[10px] leading-relaxed text-stone-500">
          Las piezas se extraen de los paneles del mueble y se colocan en la placa con un algoritmo guillotine
          básico (sustituible). Ajusta dimensiones del tablero y activa la vista para ver desperdicio.
        </p>
      ) : null}
    </div>
  );
}
