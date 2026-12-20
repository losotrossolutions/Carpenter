import { useCallback, useEffect, useRef, useState } from 'react';
import { FurniturePalette } from '@/components/FurniturePalette';
import { Furniture2DView } from '@/components/Furniture2DView';
import { FurnitureViewport } from '@/components/FurnitureViewport';
import { FurnitureBudgetPanel } from '@/components/FurnitureBudgetPanel';
import { BoardLayoutView } from '@/components/BoardLayoutView';
import { BoardOptimizationToolbar } from '@/components/BoardOptimizationToolbar';
import { FurnitureConfigPanel } from '@/components/FurnitureConfigPanel';
import { ViewFullscreenHost } from '@/components/ViewFullscreenHost';
import { normalizeFurnitureModule } from '@core/structure';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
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

  /** Pestaña activa del editor; la vista 2D es la principal por defecto. */
  const [activeView, setActiveView] = useState<FullscreenEditorView>('2D');
  const boardTabAvailable =
    boardProjectMode === 'board_optimized' && showBoardOptimizationView;

  /** Si la pestaña de tablero deja de estar disponible, volver a la vista 2D. */
  useEffect(() => {
    if (activeView === 'BOARD' && !boardTabAvailable) {
      setActiveView('2D');
    }
  }, [activeView, boardTabAvailable]);

  const selectView = useCallback((view: FullscreenEditorView) => {
    setActiveView(view);
    // Al revelar el lienzo 3D (estaba en display:none) hay que forzar el remedido del canvas.
    if (view === '3D') {
      const relayout = () => useAppStore.getState().requestFurnitureViewportCanvasRelayout();
      relayout();
      requestAnimationFrame(() => {
        relayout();
        requestAnimationFrame(() => {
          relayout();
          window.dispatchEvent(new Event('resize'));
        });
      });
    }
  }, []);

  const tabs: { id: FullscreenEditorView; label: string }[] = [
    { id: '2D', label: 'Vista 2D' },
    { id: '3D', label: 'Vista 3D' },
    ...(boardTabAvailable
      ? [{ id: 'BOARD' as FullscreenEditorView, label: 'Optimización de tablero' }]
      : []),
  ];

  useEffect(() => {
    useAppStore.setState((s) => {
      if (s.furnitureModules.length === 0) return s;
      return {
        furnitureModules: s.furnitureModules.map((m) =>
          normalizeFurnitureModule({ ...m }, selectFurnitureCatalog(s)),
        ),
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

      {/* Barra de pestañas de vistas (2D principal, 3D y optimización de tablero). */}
      <div
        role="tablist"
        aria-label="Vistas del editor de mueble"
        className="mb-3 flex flex-wrap items-center gap-1 border-b border-stone-300/80"
      >
        {tabs.map((tab) => {
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectView(tab.id)}
              className={`-mb-px rounded-t-lg border-b-2 px-4 py-2 text-xs font-semibold uppercase tracking-wide transition ${
                active
                  ? 'border-accent bg-white text-ink'
                  : 'border-transparent text-stone-500 hover:bg-white/60 hover:text-stone-700'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* La fila tiene altura acotada (`minmax`) para que las tres columnas la compartan:
          el panel central de la vista iguala así la altura de catálogo y parametría, y la
          vista 2D recibe una altura definida (sin bucle de medición del SVG). */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[250px_minmax(680px,1fr)_300px] lg:[grid-template-rows:minmax(480px,72vh)]">
        <div className="h-full min-h-[360px]">
          <FurniturePalette className="h-full max-h-none border-stone-300/60 bg-white" />
        </div>

        {/* Contenedor de la vista activa: las tres vistas se mantienen montadas y se
            ocultan con `hidden` para preservar cámara 3D y zoom/pan 2D entre pestañas. */}
        <div className="relative h-[72vh] min-h-[480px] min-w-0 lg:h-full">
          <ViewFullscreenHost
            view="2D"
            className={`h-full min-h-[480px] ${activeView === '2D' ? '' : 'hidden'}`}
          >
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

          <ViewFullscreenHost
            view="3D"
            className={`h-full min-h-[480px] w-full min-w-0 max-w-full overflow-hidden ${
              activeView === '3D' ? '' : 'hidden'
            }`}
          >
            <FurnitureViewport className="h-full min-h-0" />
          </ViewFullscreenHost>

          {boardTabAvailable ? (
            <ViewFullscreenHost
              view="BOARD"
              className={`h-full min-h-[480px] w-full ${activeView === 'BOARD' ? '' : 'hidden'}`}
            >
              <BoardLayoutView
                modules={furnitureModules}
                board={boardSpec}
                className="h-full min-h-0"
              />
            </ViewFullscreenHost>
          ) : null}
        </div>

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

      <div className="mt-4">
        <FurnitureBudgetPanel modules={furnitureModules} selectedModuleId={sceneSelectedModuleId} />
      </div>
    </div>
  );
}
