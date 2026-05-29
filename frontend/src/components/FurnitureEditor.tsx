import { useEffect, useRef } from 'react';
import { FurniturePalette } from '@/components/FurniturePalette';
import { Furniture2DView } from '@/components/Furniture2DView';
import { FurnitureViewport } from '@/components/FurnitureViewport';
import { FurnitureBudgetPanel } from '@/components/FurnitureBudgetPanel';
import { BoardLayoutView } from '@/components/BoardLayoutView';
import { BoardOptimizationToolbar } from '@/components/BoardOptimizationToolbar';
import { FurnitureConfigPanel } from '@/components/FurnitureConfigPanel';
import { ViewFullscreenHost } from '@/components/ViewFullscreenHost';
import { normalizeFurnitureModule } from '@/lib/furnitureStructure';
import { useAppStore, type FullscreenEditorView } from '@/store/useAppStore';

/** Misma clase que en `DimensionLabels` (wrapper de &lt;Html&gt; drei). */
const F3D_HTML_OVERLAY_CLASS = 'f3d-html-overlay';

export function FurnitureEditor() {
  const furnitureModules = useAppStore((s) => s.furnitureModules);
  const sceneSelectedModuleId = useAppStore((s) => s.sceneSelectedModuleId);
  const boardProjectMode = useAppStore((s) => s.boardProjectMode);
  const boardSpec = useAppStore((s) => s.boardSpec);
  const showBoardOptimizationView = useAppStore((s) => s.showBoardOptimizationView);
  const selected = furnitureModules.find((m) => m.id === sceneSelectedModuleId) ?? null;

  useEffect(() => {
    useAppStore.setState((s) => {
      if (s.furnitureModules.length === 0) return s;
      return {
        furnitureModules: s.furnitureModules.map((m) => normalizeFurnitureModule({ ...m })),
      };
    });
  }, []);

  /** Un solo listener: evita carreras entre 3× ViewFullscreenHost y permite detectar qué panel salió de fullscreen. */
  const prevFullscreenElRef = useRef<Element | null>(
    typeof document !== 'undefined' ? document.fullscreenElement : null,
  );
  useEffect(() => {
    const bump3dCanvas = () => useAppStore.getState().requestFurnitureViewportCanvasRelayout();
    const nudgeDocumentScroll = () => {
      document.documentElement.scrollLeft = 0;
      document.body.scrollLeft = 0;
      window.scrollTo(0, window.scrollY);
    };
    const onFs = () => {
      const now = document.fullscreenElement;
      const prev = prevFullscreenElRef.current;
      const exited = !now;
      if (exited && prev instanceof HTMLElement && prev.dataset.fullscreenHost === '3D') {
        bump3dCanvas();
        window.setTimeout(bump3dCanvas, 0);
        window.setTimeout(bump3dCanvas, 80);
        window.setTimeout(bump3dCanvas, 200);
        window.setTimeout(bump3dCanvas, 450);
      }
      if (exited) {
        useAppStore.setState({ fullscreenView: null });
        nudgeDocumentScroll();
        requestAnimationFrame(() => {
          nudgeDocumentScroll();
          requestAnimationFrame(() => {
            nudgeDocumentScroll();
            window.dispatchEvent(new Event('resize'));
          });
        });
      } else if (now instanceof HTMLElement) {
        const tag = now.dataset.fullscreenHost;
        if (tag === '2D' || tag === '3D' || tag === 'BOARD') {
          useAppStore.setState({ fullscreenView: tag as FullscreenEditorView });
        }
      }
      prevFullscreenElRef.current = now;
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (
        t.closest('[data-furniture-editor-2d]') ||
        t.closest('[data-furniture-editor-3d]') ||
        t.closest('[data-furniture-config-panel]') ||
        t.closest('[data-furniture-board-layout]') ||
        t.closest('[data-furniture-fullscreen-ui]') ||
        t.closest(`.${F3D_HTML_OVERLAY_CLASS}`)
      ) {
        return;
      }
      useAppStore.getState().resetFurnitureSubPick();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  return (
    <div className="max-w-full min-w-0 overflow-x-hidden rounded-2xl bg-[#f3f3f3] p-4 shadow-sm">
      <BoardOptimizationToolbar />
      <div className="grid min-h-[900px] min-w-0 gap-4 overflow-x-auto lg:grid-rows-[minmax(360px,42vh)_minmax(460px,1fr)_auto]">
        <div className="grid min-h-[360px] min-w-0 gap-4 lg:grid-cols-[250px_minmax(820px,1fr)_300px]">
          <div className="h-full min-h-[360px]">
            <FurniturePalette className="h-full max-h-none border-stone-300/60 bg-white" />
          </div>

          <ViewFullscreenHost view="2D" className="h-full min-h-[360px]">
            {selected ? (
              <Furniture2DView mod={selected} />
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-xl border border-dashed border-stone-400/60 bg-white/60 text-center">
                <div className="max-w-sm px-4">
                  <p className="text-sm font-medium text-stone-700">Ningún mueble seleccionado</p>
                  <p className="mt-2 text-xs leading-relaxed text-stone-500">
                    Añade un cuerpo desde el catálogo para comenzar la edición técnica.
                  </p>
                </div>
              </div>
            )}
          </ViewFullscreenHost>

          <div className="h-full min-h-[360px] overflow-y-auto">
            {selected ? (
              <FurnitureConfigPanel module={selected} showPositionFields={false} />
            ) : (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white/80 p-4 text-center text-xs text-stone-500">
                La parametría aparece al seleccionar o crear un mueble.
              </div>
            )}
          </div>
        </div>

        <ViewFullscreenHost view="3D" className="h-full min-h-0 w-full min-w-0 max-w-full overflow-hidden">
          <FurnitureViewport className="h-full min-h-0" />
        </ViewFullscreenHost>

        <FurnitureBudgetPanel modules={furnitureModules} selectedModuleId={sceneSelectedModuleId} />

        {boardProjectMode === 'board_optimized' && showBoardOptimizationView ? (
          <ViewFullscreenHost view="BOARD" className="mt-4 w-full min-h-[min(520px,55vh)]">
            <BoardLayoutView modules={furnitureModules} board={boardSpec} className="h-full min-h-0" />
          </ViewFullscreenHost>
        ) : null}
      </div>
    </div>
  );
}
