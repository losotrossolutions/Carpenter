import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { FurnitureModule } from '@/store/furnitureTypes';
import {
  boundaryFloorY,
  innerVerticalShelfBounds,
  MIN_COMPARTMENT_WIDTH_M,
  MIN_SECTION_HEIGHT_M,
  newId,
} from '@/lib/furnitureStructure';
import { buildFurniturePanels } from '@core/geometry';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import { parseFrontPanelId } from '@/lib/frontPanels';
import { useAppStore } from '@/store/useAppStore';
import type { FurniturePick } from '@/store/useAppStore';
import {
  EditableDimension,
  formatDimensionDisplay,
  foreignObjectXhtmlProps,
} from '@/components/EditableDimension';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const WHEEL_FACTOR = 1.09;
/** Mueble ocupa ~80 % del área útil del contenedor (baseScale). */
const FIT_MARGIN = 0.8;
/** Ancho mínimo del rectángulo del mueble en unidades papel (legibilidad vanos). */
const MIN_PLOT_PAPER = 360;

type Props = {
  mod: FurnitureModule;
  className?: string;
};

type DragState =
  | { type: 'divider'; boundaryIndex: number; lastSvgX: number }
  | { type: 'shelf'; compartmentId: string; boundaryIndex: number; lastSvgY: number };

type ContentBounds = { minX: number; minY: number; maxX: number; maxY: number };

type Viewport = { zoom: number; panX: number; panY: number };

function zoomViewportAtPoint(
  mx: number,
  my: number,
  factor: number,
  v: Viewport,
  cw: number,
  ch: number,
  cx: number,
  cy: number,
  baseScale: number,
): Viewport {
  const effOld = baseScale * v.zoom;
  const worldX = (mx - v.panX - cw / 2) / effOld + cx;
  const worldY = (my - v.panY - ch / 2) / effOld + cy;
  const newZ = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor));
  const effNew = baseScale * newZ;
  const panX = mx - cw / 2 - effNew * (worldX - cx);
  const panY = my - ch / 2 - effNew * (worldY - cy);
  return { zoom: newZ, panX, panY };
}

function clientToSvgPoint(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) {
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    return {
      x: ((clientX - r.left) / r.width) * vb.width,
      y: ((clientY - r.top) / r.height) * vb.height,
    };
  }
  const p = pt.matrixTransform(ctm.inverse());
  return { x: p.x, y: p.y };
}

export const Furniture2DView = memo(function Furniture2DView({ mod, className = '' }: Props) {
  const selectModule = useAppStore((s) => s.selectModule);
  const setFurniturePick = useAppStore((s) => s.setFurniturePick);
  const furniturePick = useAppStore((s) => s.furniturePick);
  const nudgeDividerBoundary = useAppStore((s) => s.nudgeDividerBoundary);
  const nudgeSectionBoundaryInModule = useAppStore((s) => s.nudgeSectionBoundaryInModule);
  const setSectionHeightInModule = useAppStore((s) => s.setSectionHeightInModule);
  const updateCompartmentWidth = useAppStore((s) => s.updateCompartmentWidth);
  const updateFurnitureModule = useAppStore((s) => s.updateFurnitureModule);
  const dimensionDisplayUnit = useAppStore((s) => s.dimensionDisplayUnit);
  const resetFurnitureSubPick = useAppStore((s) => s.resetFurnitureSubPick);
  const deleteFurniturePickTarget = useAppStore((s) => s.deleteFurniturePickTarget);
  const furniture2DFitGeneration = useAppStore((s) => s.furniture2DFitGeneration);
  const addShelfMidInSectionInModule = useAppStore((s) => s.addShelfMidInSectionInModule);
  const addShelfToModule = useAppStore((s) => s.addShelfToModule);
  const frontsDisplay = useAppStore((s) => s.frontsDisplay);
  const catalog = useAppStore(selectFurnitureCatalog);

  const selectedPick: FurniturePick | null =
    furniturePick.moduleId === mod.id ? furniturePick.pick : null;

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const spaceDownRef = useRef(false);
  const panDragRef = useRef<{ lastX: number; lastY: number } | null>(null);

  const [containerSize, setContainerSize] = useState({ w: 800, h: 520 });
  const [drag, setDrag] = useState<DragState | null>(null);
  const [viewport, setViewport] = useState<Viewport>({ zoom: 1, panX: 0, panY: 0 });
  const [panning, setPanning] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (!cr) return;
      const w = Math.max(120, cr.width);
      const h = Math.max(120, cr.height);
      setContainerSize({ w, h });
    });
    ro.observe(el);
    const r = el.getBoundingClientRect();
    setContainerSize({ w: Math.max(120, r.width), h: Math.max(120, r.height) });
    return () => ro.disconnect();
  }, []);

  const geometry = useMemo(() => {
    const paperW = 1400;
    const paperH = 920;

    const leftPad = 110;
    const topPad = 72;
    const rightPad = 160;
    const bottomPad = 130;
    const maxPlotW = paperW - leftPad - rightPad;
    const maxPlotH = paperH - topPad - bottomPad;

    const fitScale = Math.min(maxPlotW / mod.width, maxPlotH / mod.height);
    const scale = Math.max(1, fitScale, MIN_PLOT_PAPER / Math.max(0.08, mod.width));

    const plotW = mod.width * scale;
    const plotH = mod.height * scale;
    const x0 = leftPad + (maxPlotW - plotW) / 2;
    const y0 = topPad + (maxPlotH - plotH) / 2;

    const toX = (xMetersFromLeft: number) => x0 + xMetersFromLeft * scale;
    const toY = (yMetersFromFloor: number) => y0 + (mod.height - yMetersFromFloor) * scale;

    const boundaries: { idx: number; xM: number; x: number }[] = [];
    let acc = 0;
    for (let i = 0; i < mod.compartments.length - 1; i++) {
      acc += mod.compartments[i].width;
      boundaries.push({ idx: i, xM: acc, x: toX(acc) });
    }

    const compartments = mod.compartments.map((c, i) => {
      const xM0 = mod.compartments.slice(0, i).reduce((s, p) => s + p.width, 0);
      const xM1 = xM0 + c.width;
      const x1 = toX(xM1);
      const x = toX(xM0);
      return {
        id: c.id,
        widthM: c.width,
        xM0,
        xM1,
        x,
        x1,
        centerX: (x + x1) / 2,
        index: i,
      };
    });

    const { yMin: innerYMin, yMax: innerYMax } = innerVerticalShelfBounds(mod);
    const innerSpanM = Math.max(1e-6, innerYMax - innerYMin);
    /** Escala el vano útil interior a toda la altura del rectángulo 2D (sin bandas blancas arriba/abajo). */
    const mapInnerYToSvg = (yM: number) => {
      const u = Math.min(1, Math.max(0, (yM - innerYMin) / innerSpanM));
      return y0 + plotH * (1 - u);
    };

    const shelves: Array<{
      compartmentId: string;
      boundaryIndex: number;
      yM: number;
      y: number;
      x0: number;
      x1: number;
      handleX: number;
    }> = [];
    for (const c of mod.compartments) {
      const comp = compartments.find((gc) => gc.id === c.id);
      if (!comp || !c.sections?.length) continue;
      for (let b = 0; b < c.sections.length - 1; b++) {
        const yM = boundaryFloorY(c.sections, b, innerYMin);
        shelves.push({
          compartmentId: c.id,
          boundaryIndex: b,
          yM,
          y: mapInnerYToSvg(yM),
          x0: comp.x,
          x1: comp.x1,
          handleX: comp.x1 - 8,
        });
      }
    }

    const nComp = compartments.length;
    const labelStagger = nComp > 5 ? 16 : nComp > 3 ? 10 : 0;

    const contentBounds: ContentBounds = {
      minX: Math.min(12, x0 - 36),
      minY: Math.min(12, y0 - topPad + 8),
      maxX: x0 + plotW + 148,
      maxY: y0 + plotH + 64,
    };

    return {
      x0,
      y0,
      plotW,
      plotH,
      scale,
      toX,
      toY,
      innerYMin,
      innerYMax,
      innerSpanM,
      mapInnerYToSvg,
      boundaries,
      compartments,
      shelves,
      contentBounds,
      labelStagger,
    };
  }, [mod]);

  /** Frentes en coordenadas del papel (mismo mapeo exterior que el contorno del mueble). */
  const fronts = useMemo(() => {
    if (frontsDisplay === 'hidden') return [];
    const { toX, toY, scale } = geometry;
    return buildFurniturePanels(mod, catalog)
      .filter((p) => p.role === 'door' || p.role === 'drawerFront')
      .map((p) => {
        const parsed = parseFrontPanelId(p.id);
        const zone = parsed ? mod.fronts?.[parsed.compartmentId]?.[parsed.zoneIndex] : undefined;
        const hinge: 'left' | 'right' =
          p.role !== 'door'
            ? 'left'
            : parsed?.leaf === 'l'
              ? 'left'
              : parsed?.leaf === 'r'
                ? 'right'
                : zone?.hinge === 'right'
                  ? 'right'
                  : 'left';
        const xL = toX(p.position[0] + mod.width / 2 - p.size[0] / 2);
        const xR = toX(p.position[0] + mod.width / 2 + p.size[0] / 2);
        const yTop = toY(p.position[1] + p.size[1] / 2);
        const yBottom = toY(p.position[1] - p.size[1] / 2);
        return {
          id: p.id,
          isDoor: p.role === 'door',
          hinge,
          xL,
          xR,
          yTop,
          yBottom,
          widthSvg: p.size[0] * scale,
        };
      });
  }, [mod, catalog, frontsDisplay, geometry]);

  const { cx, cy, bw, bh } = useMemo(() => {
    const b = geometry.contentBounds;
    const bw0 = Math.max(1, b.maxX - b.minX);
    const bh0 = Math.max(1, b.maxY - b.minY);
    return {
      cx: (b.minX + b.maxX) / 2,
      cy: (b.minY + b.maxY) / 2,
      bw: bw0,
      bh: bh0,
    };
  }, [geometry.contentBounds]);

  const { w: cw, h: ch } = containerSize;

  const baseScale = useMemo(() => {
    if (cw < 8 || ch < 8) return 1;
    return FIT_MARGIN * Math.min(cw / bw, ch / bh);
  }, [cw, ch, bw, bh]);

  const eff = baseScale * viewport.zoom;
  const strokePaper = 1.35 / eff;
  const markerPaper = 8 / eff;

  const markerId = useMemo(() => `arrow-blue-${mod.id.slice(0, 8)}`, [mod.id]);

  const resetView = useCallback(() => {
    setViewport({ zoom: 1, panX: 0, panY: 0 });
  }, []);

  useEffect(() => {
    resetView();
  }, [mod.id, resetView]);

  useEffect(() => {
    if (furniture2DFitGeneration === 0) return;
    resetView();
  }, [furniture2DFitGeneration, resetView]);

  useEffect(() => {
    setViewport((v) => ({ ...v, panX: 0, panY: 0 }));
  }, [cw, ch]);

  const applyZoomAtPoint = useCallback(
    (mx: number, my: number, factor: number) => {
      setViewport((v) => zoomViewportAtPoint(mx, my, factor, v, cw, ch, cx, cy, baseScale));
    },
    [cw, ch, cx, cy, baseScale],
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { x: mx, y: my } = clientToSvgPoint(svg, e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? WHEEL_FACTOR : 1 / WHEEL_FACTOR;
      setViewport((v) => zoomViewportAtPoint(mx, my, factor, v, cw, ch, cx, cy, baseScale));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [cw, ch, cx, cy, baseScale]);

  const zoomIn = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const { x: mx, y: my } = clientToSvgPoint(svg, r.left + r.width / 2, r.top + r.height / 2);
    applyZoomAtPoint(mx, my, WHEEL_FACTOR);
  }, [applyZoomAtPoint]);

  const zoomOut = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const { x: mx, y: my } = clientToSvgPoint(svg, r.left + r.width / 2, r.top + r.height / 2);
    applyZoomAtPoint(mx, my, 1 / WHEEL_FACTOR);
  }, [applyZoomAtPoint]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        spaceDownRef.current = true;
        setSpaceHeld(true);
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceDownRef.current = false;
        setSpaceHeld(false);
      }
    };
    const onBlur = () => {
      spaceDownRef.current = false;
      setSpaceHeld(false);
    };
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    if (!drag) return;
    const svg = svgRef.current;
    if (!svg) return;

    const onMove = (e: PointerEvent) => {
      const cur = clientToSvgPoint(svg, e.clientX, e.clientY);
      if (drag.type === 'divider') {
        const dSvg = cur.x - drag.lastSvgX;
        if (dSvg !== 0) {
          const dPaper = dSvg / eff;
          const dMeters = dPaper / geometry.scale;
          nudgeDividerBoundary(mod.id, drag.boundaryIndex, dMeters);
          setDrag({ ...drag, lastSvgX: cur.x });
        }
      } else {
        const dSvg = cur.y - drag.lastSvgY;
        if (dSvg !== 0) {
          const dPaper = dSvg / eff;
          const dMeters = -dPaper / geometry.scale;
          nudgeSectionBoundaryInModule(mod.id, drag.compartmentId, drag.boundaryIndex, dMeters);
          setDrag({ ...drag, lastSvgY: cur.y });
        }
      }
    };
    const onUp = () => setDrag(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [drag, eff, geometry.scale, mod.id, nudgeDividerBoundary, nudgeSectionBoundaryInModule]);

  useEffect(() => {
    if (!panning) return;
    const svg = svgRef.current;
    if (!svg) return;

    const onMove = (e: PointerEvent) => {
      const p = panDragRef.current;
      if (!p) return;
      const cur = clientToSvgPoint(svg, e.clientX, e.clientY);
      const dx = cur.x - p.lastX;
      const dy = cur.y - p.lastY;
      panDragRef.current = { lastX: cur.x, lastY: cur.y };
      setViewport((v) => ({ ...v, panX: v.panX + dx, panY: v.panY + dy }));
    };
    const onUp = () => {
      panDragRef.current = null;
      setPanning(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [panning]);

  const onPanPointerDownCapture = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    const pan = e.button === 1 || (e.button === 0 && spaceDownRef.current);
    if (!pan) return;
    e.preventDefault();
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    const cur = clientToSvgPoint(svg, e.clientX, e.clientY);
    panDragRef.current = { lastX: cur.x, lastY: cur.y };
    setPanning(true);
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }, []);

  const onTotalWidthChange = useCallback(
    (m: number) => {
      const modCur = useAppStore.getState().furnitureModules.find((x) => x.id === mod.id);
      if (!modCur) return;
      const minTotal = modCur.compartments.length * MIN_COMPARTMENT_WIDTH_M;
      updateFurnitureModule(mod.id, { width: Math.max(minTotal, m) });
    },
    [mod.id, updateFurnitureModule],
  );

  const onTotalHeightChange = useCallback(
    (m: number) => updateFurnitureModule(mod.id, { height: Math.max(0.08, m) }),
    [mod.id, updateFurnitureModule],
  );

  const onCompartmentWidthChange = useCallback(
    (compartmentId: string, m: number) => updateCompartmentWidth(mod.id, compartmentId, m),
    [mod.id, updateCompartmentWidth],
  );

  const onSectionHeightChange = useCallback(
    (compartmentId: string, sectionIndex: number, m: number) =>
      setSectionHeightInModule(mod.id, compartmentId, sectionIndex, m),
    [mod.id, setSectionHeightInModule],
  );

  const onEmptySectionsHeightChange = useCallback(
    (compartmentId: string, m: number) => {
      updateFurnitureModule(mod.id, {
        compartments: mod.compartments.map((col) =>
          col.id !== compartmentId ? col : { ...col, sections: [{ id: newId(), height: m }] },
        ),
      });
    },
    [mod.id, mod.compartments, updateFurnitureModule],
  );

  const { zoom, panX, panY } = viewport;

  const canDeleteSelection = useMemo(() => {
    if (
      !selectedPick ||
      selectedPick.type === 'module' ||
      selectedPick.type === 'panel' ||
      selectedPick.type === 'front'
    ) {
      return false;
    }
    if (selectedPick.type === 'compartment') return mod.compartments.length > 1;
    if (selectedPick.type === 'divider') {
      return (
        mod.compartments.length > 1 &&
        selectedPick.boundaryIndex + 1 < mod.compartments.length
      );
    }
    if (selectedPick.type === 'shelf' || selectedPick.type === 'section') {
      const c = mod.compartments.find((x) => x.id === selectedPick.compartmentId);
      return (c?.sections?.length ?? 0) > 1;
    }
    return false;
  }, [selectedPick, mod.compartments]);

  const splitShelfHint = useMemo(() => {
    if (selectedPick?.type !== 'shelf') return { below: false, above: false };
    const c = mod.compartments.find((x) => x.id === selectedPick.compartmentId);
    if (!c?.sections?.length) return { below: false, above: false };
    const b = selectedPick.boundaryIndex;
    const hBelow = c.sections[b]?.height ?? 0;
    const hAbove = c.sections[b + 1]?.height ?? 0;
    return {
      below: hBelow >= 2 * MIN_SECTION_HEIGHT_M - 1e-9,
      above: hAbove >= 2 * MIN_SECTION_HEIGHT_M - 1e-9,
    };
  }, [selectedPick, mod.compartments]);

  const canSplitSelectedSectionMid = useMemo(() => {
    if (selectedPick?.type !== 'section') return false;
    const c = mod.compartments.find((x) => x.id === selectedPick.compartmentId);
    const h = c?.sections?.[selectedPick.sectionIndex]?.height ?? 0;
    return h >= 2 * MIN_SECTION_HEIGHT_M - 1e-9;
  }, [selectedPick, mod.compartments]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const t = e.target;
      if (
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        (t instanceof HTMLElement && t.isContentEditable)
      ) {
        return;
      }
      if (!canDeleteSelection) return;
      e.preventDefault();
      deleteFurniturePickTarget(mod.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mod.id, canDeleteSelection, deleteFurniturePickTarget]);

  const transformStr = `translate(${panX}, ${panY}) translate(${cw / 2}, ${ch / 2}) scale(${eff}) translate(${-cx}, ${-cy})`;

  const handleFixed = (hx: number, hy: number, children: ReactNode) => (
    <g transform={`translate(${hx},${hy}) scale(${1 / eff}) translate(${-hx},${-hy})`}>{children}</g>
  );

  return (
    <div
      ref={containerRef}
      data-furniture-editor-2d
      className={`relative flex h-full w-full flex-col rounded-xl border border-stone-300/80 bg-white shadow-sm ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-3 py-2">
        <div className="flex flex-col gap-0.5">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-stone-600">Vista 2D frontal</h4>
          <p className="text-[10px] text-stone-500">
            base {(baseScale * 100).toFixed(0)}% · zoom {(zoom * 100).toFixed(0)}% · cotas clicables
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-1 py-0.5">
            <button
              type="button"
              onClick={zoomOut}
              className="rounded px-2 py-0.5 text-xs font-medium text-stone-700 hover:bg-white"
              title="Alejar"
            >
              −
            </button>
            <span className="min-w-[2.75rem] text-center font-mono text-[10px] text-stone-600">
              {(zoom * 100).toFixed(0)}%
            </span>
            <button
              type="button"
              onClick={zoomIn}
              className="rounded px-2 py-0.5 text-xs font-medium text-stone-700 hover:bg-white"
              title="Acercar"
            >
              +
            </button>
          </div>
          <button
            type="button"
            onClick={resetView}
            className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-stone-700 hover:bg-stone-50"
            title="Centrar y zoom 100%"
          >
            Ajustar vista
          </button>
          {selectedPick &&
          selectedPick.type !== 'module' &&
          selectedPick.type !== 'panel' &&
          selectedPick.type !== 'front' ? (
            <div className="flex flex-wrap items-center gap-1 border-l border-stone-200 pl-2">
              <button
                type="button"
                disabled={!canDeleteSelection}
                onClick={() => deleteFurniturePickTarget(mod.id)}
                className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-800 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                title="Quitar vano, tabique, balda o unir tramo (Supr)"
              >
                Eliminar
              </button>
              {selectedPick.type === 'compartment' ? (
                <button
                  type="button"
                  onClick={() => addShelfToModule(mod.id, selectedPick.compartmentId)}
                  className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-stone-700 hover:bg-stone-50"
                  title="Añade una balda (divide el vano por la mitad del tramo más alto)"
                >
                  + Balda
                </button>
              ) : null}
              {selectedPick.type === 'section' && canSplitSelectedSectionMid ? (
                <button
                  type="button"
                  onClick={() =>
                    addShelfMidInSectionInModule(
                      mod.id,
                      selectedPick.compartmentId,
                      selectedPick.sectionIndex,
                    )
                  }
                  className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-stone-700 hover:bg-stone-50"
                  title="Nueva junta a mitad de este hueco"
                >
                  + Balda en tramo
                </button>
              ) : null}
              {selectedPick.type === 'shelf' ? (
                <>
                  {splitShelfHint.below ? (
                    <button
                      type="button"
                      onClick={() =>
                        addShelfMidInSectionInModule(
                          mod.id,
                          selectedPick.compartmentId,
                          selectedPick.boundaryIndex,
                        )
                      }
                      className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-stone-700 hover:bg-stone-50"
                      title="Partir el hueco debajo de esta junta"
                    >
                      + Vanos abajo
                    </button>
                  ) : null}
                  {splitShelfHint.above ? (
                    <button
                      type="button"
                      onClick={() =>
                        addShelfMidInSectionInModule(
                          mod.id,
                          selectedPick.compartmentId,
                          selectedPick.boundaryIndex + 1,
                        )
                      }
                      className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-stone-700 hover:bg-stone-50"
                      title="Partir el hueco encima de esta junta"
                    >
                      + Vanos arriba
                    </button>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
          <p className="text-[10px] text-stone-500 max-sm:hidden">
            Rueda · zoom 50–300% · Espacio+arrastrar · pan
          </p>
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${cw} ${ch}`}
        className={`min-h-0 flex-1 w-full touch-none bg-white ${panning ? 'cursor-grabbing' : spaceHeld ? 'cursor-grab' : ''}`}
        onPointerDownCapture={onPanPointerDownCapture}
        style={{ cursor: panning ? 'grabbing' : spaceHeld ? 'grab' : undefined }}
      >
        <defs>
          <marker
            id={markerId}
            markerUnits="userSpaceOnUse"
            markerWidth={markerPaper}
            markerHeight={markerPaper}
            refX={markerPaper * 0.5}
            refY={markerPaper * 0.5}
            orient="auto"
          >
            <path
              d={`M0,0 L${markerPaper},${markerPaper * 0.5} L0,${markerPaper} z`}
              fill="#2563eb"
            />
          </marker>
        </defs>

        <g transform={transformStr}>
          <rect
            x={geometry.contentBounds.minX}
            y={geometry.contentBounds.minY}
            width={Math.max(1, geometry.contentBounds.maxX - geometry.contentBounds.minX)}
            height={Math.max(1, geometry.contentBounds.maxY - geometry.contentBounds.minY)}
            fill="transparent"
            style={{ pointerEvents: 'all' }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              if (e.target !== e.currentTarget) return;
              resetFurnitureSubPick();
            }}
          />
          <rect
            x={geometry.x0}
            y={geometry.y0}
            width={geometry.plotW}
            height={geometry.plotH}
            fill="#ffffff"
            stroke="#111827"
            strokeWidth={strokePaper}
            onClick={() => {
              selectModule(mod.id);
              setFurniturePick({ type: 'module' });
            }}
          />

          {geometry.compartments.map((c) => {
            const active =
              selectedPick?.type === 'compartment' && selectedPick.compartmentId === c.id;
            return (
              <rect
                key={`comp-${c.id}`}
                x={c.x}
                y={geometry.y0}
                width={Math.max(0, c.x1 - c.x)}
                height={geometry.plotH}
                fill={active ? '#dbeafe' : 'transparent'}
                opacity={active ? 0.65 : 0}
                onClick={(e) => {
                  e.stopPropagation();
                  selectModule(mod.id);
                  setFurniturePick({ type: 'compartment', compartmentId: c.id });
                }}
              />
            );
          })}

          {geometry.compartments.map((gc) => {
            if (
              selectedPick?.type === 'section' &&
              selectedPick.compartmentId === gc.id
            ) {
              return (
                <rect
                  key={`section-col-bg-${gc.id}`}
                  x={gc.x}
                  y={geometry.y0}
                  width={Math.max(0, gc.x1 - gc.x)}
                  height={geometry.plotH}
                  fill="#7dd3fc"
                  opacity={0.2}
                  pointerEvents="none"
                />
              );
            }
            return null;
          })}

          {geometry.compartments.flatMap((gc) => {
            const c = mod.compartments.find((x) => x.id === gc.id);
            if (!c?.sections?.length) return [];
            const innerSpanM = geometry.innerSpanM;
            let yBottom = geometry.y0 + geometry.plotH;
            return c.sections.map((sec, si) => {
              const isLast = si === c.sections.length - 1;
              const hSvg = isLast
                ? yBottom - geometry.y0
                : Math.max(1, Math.round((sec.height / innerSpanM) * geometry.plotH));
              const yRect = yBottom - hSvg;
              yBottom = yRect;
              const secPick =
                selectedPick?.type === 'section' &&
                selectedPick.compartmentId === c.id &&
                selectedPick.sectionIndex === si;
              const vanoPick =
                selectedPick?.type === 'compartment' && selectedPick.compartmentId === c.id;
              const pickSection = (e: React.PointerEvent | React.MouseEvent) => {
                e.stopPropagation();
                selectModule(mod.id);
                setFurniturePick({ type: 'section', compartmentId: c.id, sectionIndex: si });
              };
              return (
                <rect
                  key={`sec-hit-${c.id}-${si}`}
                  x={gc.x}
                  y={yRect}
                  width={Math.max(0, gc.x1 - gc.x)}
                  height={hSvg}
                  fill={secPick ? '#7dd3fc' : vanoPick ? '#bae6fd' : 'transparent'}
                  opacity={secPick ? 0.45 : vanoPick ? 0.22 : 0}
                  style={{ cursor: 'pointer', touchAction: 'manipulation' }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    pickSection(e);
                  }}
                />
              );
            });
          })}

          <line
            x1={geometry.x0}
            y1={geometry.y0 + geometry.plotH + 44}
            x2={geometry.x0 + geometry.plotW}
            y2={geometry.y0 + geometry.plotH + 44}
            stroke="#2563eb"
            strokeWidth={strokePaper}
            markerStart={`url(#${markerId})`}
            markerEnd={`url(#${markerId})`}
          />
          <line
            x1={geometry.x0}
            y1={geometry.y0 + geometry.plotH + 8}
            x2={geometry.x0}
            y2={geometry.y0 + geometry.plotH + 44}
            stroke="#2563eb"
            strokeWidth={strokePaper * 0.85}
          />
          <line
            x1={geometry.x0 + geometry.plotW}
            y1={geometry.y0 + geometry.plotH + 8}
            x2={geometry.x0 + geometry.plotW}
            y2={geometry.y0 + geometry.plotH + 44}
            stroke="#2563eb"
            strokeWidth={strokePaper * 0.85}
          />
          {handleFixed(
            geometry.x0 + geometry.plotW / 2,
            geometry.y0 + geometry.plotH + 36,
            <foreignObject
              x={geometry.x0 + geometry.plotW / 2 - 150}
              y={geometry.y0 + geometry.plotH + 14}
              width={300}
              height={46}
            >
              <div
                {...foreignObjectXhtmlProps()}
                className="flex h-full items-center justify-center"
              >
                <EditableDimension
                  value={mod.width}
                  displayUnit={dimensionDisplayUnit}
                  onChange={onTotalWidthChange}
                  title="Ancho total del mueble"
                  className="!text-[13px]"
                  onBeforeEdit={() => selectModule(mod.id)}
                />
              </div>
            </foreignObject>,
          )}

          <line
            x1={geometry.x0 + geometry.plotW + 58}
            y1={geometry.y0}
            x2={geometry.x0 + geometry.plotW + 58}
            y2={geometry.y0 + geometry.plotH}
            stroke="#2563eb"
            strokeWidth={strokePaper}
            markerStart={`url(#${markerId})`}
            markerEnd={`url(#${markerId})`}
          />
          <line
            x1={geometry.x0 + geometry.plotW + 12}
            y1={geometry.y0}
            x2={geometry.x0 + geometry.plotW + 58}
            y2={geometry.y0}
            stroke="#2563eb"
            strokeWidth={strokePaper * 0.85}
          />
          <line
            x1={geometry.x0 + geometry.plotW + 12}
            y1={geometry.y0 + geometry.plotH}
            x2={geometry.x0 + geometry.plotW + 58}
            y2={geometry.y0 + geometry.plotH}
            stroke="#2563eb"
            strokeWidth={strokePaper * 0.85}
          />
          {handleFixed(
            geometry.x0 + geometry.plotW + 96,
            geometry.y0 + geometry.plotH / 2,
            <foreignObject
              x={geometry.x0 + geometry.plotW + 56}
              y={geometry.y0 + geometry.plotH / 2 - 22}
              width={220}
              height={46}
            >
              <div
                {...foreignObjectXhtmlProps()}
                className="flex h-full items-center justify-center"
              >
                <EditableDimension
                  value={mod.height}
                  displayUnit={dimensionDisplayUnit}
                  onChange={onTotalHeightChange}
                  title="Alto total del mueble"
                  className="!text-[13px]"
                  onBeforeEdit={() => selectModule(mod.id)}
                />
              </div>
            </foreignObject>,
          )}

          {geometry.compartments.map((c) => {
            const stagger = geometry.labelStagger > 0 ? (c.index % 3) * geometry.labelStagger : 0;
            const yDimLine = geometry.y0 - 22 - stagger;
            const yText = yDimLine - 16;
            const wFo = Math.max(64, Math.min(300, c.x1 - c.x - 12));
            return (
              <g key={`wd-${c.id}`}>
                <line
                  x1={c.x}
                  y1={yDimLine}
                  x2={c.x1}
                  y2={yDimLine}
                  stroke="#2563eb"
                  strokeWidth={strokePaper * 0.85}
                  markerStart={`url(#${markerId})`}
                  markerEnd={`url(#${markerId})`}
                  style={{ pointerEvents: 'none' }}
                />
                <line
                  x1={c.x}
                  y1={geometry.y0}
                  x2={c.x}
                  y2={yDimLine}
                  stroke="#2563eb"
                  strokeWidth={strokePaper * 0.85}
                  style={{ pointerEvents: 'none' }}
                />
                <line
                  x1={c.x1}
                  y1={geometry.y0}
                  x2={c.x1}
                  y2={yDimLine}
                  stroke="#2563eb"
                  strokeWidth={strokePaper * 0.85}
                  style={{ pointerEvents: 'none' }}
                />
                {handleFixed(
                  c.centerX,
                  yText,
                  <foreignObject
                    x={c.centerX - wFo / 2}
                    y={yText - 22}
                    width={wFo}
                    height={44}
                  >
                    <div
                      {...foreignObjectXhtmlProps()}
                      className="flex h-full items-center justify-center"
                    >
                      <EditableDimension
                        value={c.widthM}
                        displayUnit={dimensionDisplayUnit}
                        onChange={(m) => onCompartmentWidthChange(c.id, m)}
                        title="Ancho del vano"
                        className="!text-[13px]"
                        onBeforeEdit={() => {
                          selectModule(mod.id);
                          setFurniturePick({ type: 'compartment', compartmentId: c.id });
                        }}
                      />
                    </div>
                  </foreignObject>,
                )}
              </g>
            );
          })}

          {geometry.compartments.flatMap((gc) => {
            const comp = mod.compartments.find((x) => x.id === gc.id);
            if (!comp) return [];

            const innerH = geometry.innerYMax - geometry.innerYMin;

            if (!comp.sections?.length) {
              const yMidM = (geometry.innerYMin + geometry.innerYMax) / 2;
              const anchorY = geometry.mapInnerYToSvg(yMidM);
              const colW = Math.max(0, gc.x1 - gc.x);
              const anchorX = gc.x + colW / 2;
              const foW = Math.max(24, Math.min(260, colW - 10));
              return [
                <g key={`h-${comp.id}-inner`}>
                  {handleFixed(anchorX, anchorY, (
                    <foreignObject
                      x={anchorX - foW / 2}
                      y={anchorY - 22}
                      width={foW}
                      height={46}
                    >
                      <div
                        {...foreignObjectXhtmlProps()}
                        className="flex h-full items-center justify-center"
                        style={{ pointerEvents: 'none' }}
                      >
                        <span className="inline-flex max-w-full" style={{ pointerEvents: 'auto' }}>
                          <EditableDimension
                            value={innerH}
                            displayUnit={dimensionDisplayUnit}
                            onChange={(m) => onEmptySectionsHeightChange(comp.id, m)}
                            title="Alto útil del vano (sin secciones aún)"
                            className="!text-[13px]"
                            onBeforeEdit={() => {
                              selectModule(mod.id);
                              setFurniturePick({ type: 'compartment', compartmentId: comp.id });
                            }}
                          />
                        </span>
                      </div>
                    </foreignObject>
                  ))}
                </g>,
              ];
            }

            const innerSpanM = geometry.innerSpanM;
            let yBottom = geometry.y0 + geometry.plotH;
            return comp.sections.map((sec, segIndex) => {
              const isLast = segIndex === comp.sections.length - 1;
              const hSvg = isLast
                ? yBottom - geometry.y0
                : Math.max(1, Math.round((sec.height / innerSpanM) * geometry.plotH));
              const yRect = yBottom - hSvg;
              yBottom = yRect;
              const anchorY = yRect + hSvg / 2;
              const h = sec.height;
              const colW = Math.max(0, gc.x1 - gc.x);
              const anchorX = gc.x + colW / 2;
              const foW = Math.max(24, Math.min(260, colW - 10));
              return (
                <g key={`h-${gc.id}-${sec.id}`}>
                  {handleFixed(anchorX, anchorY, (
                    <foreignObject
                      x={anchorX - foW / 2}
                      y={anchorY - 22}
                      width={foW}
                      height={46}
                    >
                      <div
                        {...foreignObjectXhtmlProps()}
                        className="flex h-full items-center justify-center"
                        style={{ pointerEvents: 'none' }}
                      >
                        <span className="inline-flex max-w-full" style={{ pointerEvents: 'auto' }}>
                          <EditableDimension
                            value={h}
                            displayUnit={dimensionDisplayUnit}
                            onChange={(m) => onSectionHeightChange(gc.id, segIndex, m)}
                            prefix={
                              comp.sections.length === 1
                                ? 'Hueco '
                                : segIndex === 0
                                  ? '↓ '
                                  : segIndex === comp.sections.length - 1
                                    ? '↑ '
                                    : ''
                            }
                            title="Alto del hueco entre juntas"
                            className="!text-[13px]"
                            onBeforeEdit={() => {
                              selectModule(mod.id);
                              setFurniturePick({
                                type: 'section',
                                compartmentId: gc.id,
                                sectionIndex: segIndex,
                              });
                            }}
                          />
                        </span>
                      </div>
                    </foreignObject>
                  ))}
                </g>
              );
            });
          })}

          {(() => {
            const { x0, y0, plotW, plotH } = geometry;
            const panelHitW = Math.max(12, 20 / eff);
            const panelBorders = [
              { id: 'panel-left', x1: x0, y1: y0, x2: x0, y2: y0 + plotH },
              { id: 'panel-right', x1: x0 + plotW, y1: y0, x2: x0 + plotW, y2: y0 + plotH },
              { id: 'panel-top', x1: x0, y1: y0, x2: x0 + plotW, y2: y0 },
              { id: 'panel-bottom', x1: x0, y1: y0 + plotH, x2: x0 + plotW, y2: y0 + plotH },
            ] as const;
            return panelBorders.map((pb) => {
              const active = selectedPick?.type === 'panel' && selectedPick.panelId === pb.id;
              const vertical = pb.x1 === pb.x2;
              return (
                <g key={pb.id}>
                  {active ? (
                    <line
                      x1={pb.x1}
                      y1={pb.y1}
                      x2={pb.x2}
                      y2={pb.y2}
                      stroke="#0ea5e9"
                      strokeWidth={3 / eff}
                      style={{ pointerEvents: 'none' }}
                    />
                  ) : null}
                  <rect
                    data-panel-hit={pb.id}
                    x={vertical ? pb.x1 - panelHitW / 2 : pb.x1}
                    y={vertical ? pb.y1 : pb.y1 - panelHitW / 2}
                    width={vertical ? panelHitW : pb.x2 - pb.x1}
                    height={vertical ? pb.y2 - pb.y1 : panelHitW}
                    fill="transparent"
                    style={{ cursor: spaceHeld ? 'grab' : 'pointer' }}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      selectModule(mod.id);
                      setFurniturePick({ type: 'panel', panelId: pb.id });
                    }}
                  />
                </g>
              );
            });
          })()}

          {geometry.boundaries.map((b) => {
            const active =
              selectedPick?.type === 'divider' && selectedPick.boundaryIndex === b.idx;
            const liveDrag = drag?.type === 'divider' && drag.boundaryIndex === b.idx;
            const wL = mod.compartments[b.idx]?.width ?? 0;
            const wR = mod.compartments[b.idx + 1]?.width ?? 0;
            const dividerHitW = Math.max(14, 28 / eff);
            const onDividerPointerDown = (e: React.PointerEvent) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              const svg = svgRef.current;
              if (!svg) return;
              const p = clientToSvgPoint(svg, e.clientX, e.clientY);
              selectModule(mod.id);
              setFurniturePick({ type: 'divider', boundaryIndex: b.idx });
              setDrag({ type: 'divider', boundaryIndex: b.idx, lastSvgX: p.x });
            };
            return (
              <g key={`b-${b.idx}`}>
                <rect
                  x={b.x - dividerHitW / 2}
                  y={geometry.y0}
                  width={dividerHitW}
                  height={geometry.plotH}
                  fill="transparent"
                  style={{ cursor: 'col-resize' }}
                  onPointerDown={onDividerPointerDown}
                />
                <line
                  x1={b.x}
                  y1={geometry.y0}
                  x2={b.x}
                  y2={geometry.y0 + geometry.plotH}
                  stroke={active ? '#0ea5e9' : '#111827'}
                  strokeWidth={(active ? 2.2 : 1.2) / eff}
                  style={{ pointerEvents: 'none' }}
                />
                {handleFixed(
                  b.x,
                  geometry.y0 + geometry.plotH / 2,
                  <circle
                    cx={b.x}
                    cy={geometry.y0 + geometry.plotH / 2}
                    r={7}
                    fill={active ? '#0ea5e9' : '#2563eb'}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                    style={{ cursor: 'col-resize', pointerEvents: 'none' }}
                  />,
                )}
                {liveDrag ? (
                  <g
                    transform={`translate(${b.x}, ${geometry.y0 + geometry.plotH * 0.35}) scale(${1 / eff})`}
                  >
                    <rect
                      x={-58}
                      y={-14}
                      width={116}
                      height={22}
                      rx={4}
                      fill="#ffffff"
                      stroke="#2563eb"
                      strokeWidth={1.2}
                      opacity={0.97}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={700}
                      fill="#1e3a8a"
                      fontFamily="ui-monospace, monospace"
                    >
                      {`${formatDimensionDisplay(wL, dimensionDisplayUnit)}  |  ${formatDimensionDisplay(wR, dimensionDisplayUnit)}`}
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}

          {geometry.shelves.map((s) => {
            const active =
              selectedPick?.type === 'shelf' &&
              selectedPick.compartmentId === s.compartmentId &&
              selectedPick.boundaryIndex === s.boundaryIndex;
            const shelfHitH = Math.max(12, 22 / eff);
            const onShelfPointerDown = (e: React.PointerEvent) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              const svg = svgRef.current;
              if (!svg) return;
              const p = clientToSvgPoint(svg, e.clientX, e.clientY);
              selectModule(mod.id);
              setFurniturePick({
                type: 'shelf',
                compartmentId: s.compartmentId,
                boundaryIndex: s.boundaryIndex,
              });
              setDrag({
                type: 'shelf',
                compartmentId: s.compartmentId,
                boundaryIndex: s.boundaryIndex,
                lastSvgY: p.y,
              });
            };
            return (
              <g key={`s-${s.compartmentId}-b${s.boundaryIndex}`}>
                <rect
                  x={s.x0 + 2}
                  y={s.y - shelfHitH / 2}
                  width={Math.max(1, s.x1 - s.x0 - 4)}
                  height={shelfHitH}
                  fill="transparent"
                  style={{ cursor: 'row-resize' }}
                  onPointerDown={onShelfPointerDown}
                />
                <line
                  x1={s.x0 + 3}
                  y1={s.y}
                  x2={s.x1 - 3}
                  y2={s.y}
                  stroke={active ? '#0ea5e9' : '#111827'}
                  strokeWidth={(active ? 2.2 : 1.4) / eff}
                  style={{ pointerEvents: 'none' }}
                />
                {handleFixed(
                  s.handleX,
                  s.y,
                  <circle
                    cx={s.handleX}
                    cy={s.y}
                    r={6.5}
                    fill={active ? '#0ea5e9' : '#2563eb'}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                    style={{ cursor: 'row-resize', pointerEvents: 'none' }}
                  />,
                )}
              </g>
            );
          })}

          {fronts.map((f) => {
            const active = selectedPick?.type === 'front' && selectedPick.panelId === f.id;
            const stroke = active ? '#0ea5e9' : '#6b7280';
            const sw = (active ? 2.4 : 1.2) / eff;
            const w = f.xR - f.xL;
            const h = f.yBottom - f.yTop;
            const xHinge = f.hinge === 'left' ? f.xL : f.xR;
            const xFree = f.hinge === 'left' ? f.xR : f.xL;
            const midY = (f.yTop + f.yBottom) / 2;
            const handleHalf = Math.min(w * 0.12, 14 / eff);
            const handleY = f.yTop + Math.min(h * 0.18, 12 / eff);
            return (
              <g key={`front-${f.id}`}>
                <rect
                  x={f.xL}
                  y={f.yTop}
                  width={Math.max(0, w)}
                  height={Math.max(0, h)}
                  fill={active ? '#bae6fd' : 'none'}
                  fillOpacity={active ? 0.25 : 0}
                  stroke={stroke}
                  strokeWidth={sw}
                  style={{ pointerEvents: 'none' }}
                />
                {f.isDoor ? (
                  <>
                    {/* Símbolo de apertura: el vértice del triángulo apunta a las bisagras. */}
                    <line
                      x1={xFree}
                      y1={f.yTop}
                      x2={xHinge}
                      y2={midY}
                      stroke={stroke}
                      strokeWidth={sw * 0.8}
                      strokeDasharray={`${5 / eff} ${4 / eff}`}
                      style={{ pointerEvents: 'none' }}
                    />
                    <line
                      x1={xFree}
                      y1={f.yBottom}
                      x2={xHinge}
                      y2={midY}
                      stroke={stroke}
                      strokeWidth={sw * 0.8}
                      strokeDasharray={`${5 / eff} ${4 / eff}`}
                      style={{ pointerEvents: 'none' }}
                    />
                  </>
                ) : (
                  <line
                    x1={(f.xL + f.xR) / 2 - handleHalf}
                    y1={handleY}
                    x2={(f.xL + f.xR) / 2 + handleHalf}
                    y2={handleY}
                    stroke={stroke}
                    strokeWidth={sw * 2}
                    strokeLinecap="round"
                    style={{ pointerEvents: 'none' }}
                  />
                )}
                {handleFixed(
                  f.xL,
                  f.yTop,
                  <g
                    data-front-hit={f.id}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      selectModule(mod.id);
                      setFurniturePick({ type: 'front', panelId: f.id });
                    }}
                  >
                    <rect
                      x={f.xL + 3}
                      y={f.yTop + 3}
                      width={14}
                      height={14}
                      rx={3}
                      fill={active ? '#0ea5e9' : '#ffffff'}
                      stroke={active ? '#0369a1' : '#6b7280'}
                      strokeWidth={1}
                    />
                    <text
                      x={f.xL + 10}
                      y={f.yTop + 13.5}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={700}
                      fill={active ? '#ffffff' : '#374151'}
                      style={{ pointerEvents: 'none' }}
                    >
                      {f.isDoor ? 'P' : 'C'}
                    </text>
                  </g>,
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
});
