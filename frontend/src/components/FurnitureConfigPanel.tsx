import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FurnitureModule, HardwareConfig } from '@core/types';
import { DEFAULT_EDGE_CONFIG, shelfPanelFullId } from '@core/types';
import { getFurnitureTemplate } from '@core/templates';
import {
  boundaryFloorY,
  innerVerticalShelfBounds,
  MIN_COMPARTMENT_WIDTH_M,
  MIN_SECTION_HEIGHT_M,
} from '@core/structure';
import { defaultMaterialConfig, isBodyBoard } from '@core/materials';
import { furnitureWarnings } from '@core/fronts';
import { frontPanelLabel } from '@/lib/frontPanels';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import { slideFamilyOptions } from '@/lib/hardwareOptions';
import { formatArs } from '@/lib/formatMoney';
import { formatMetersForDisplay, parseDimensionInput } from '@/lib/dimensionInput';
import { useAppStore, type DimensionDisplayUnit, type FurniturePick } from '@/store/useAppStore';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { FurnitureConstructionSection } from '@/components/FurnitureConstructionSection';
import { PieceEdgesSection } from '@/components/PieceEdgesSection';
import { FurnitureFrontSection } from '@/components/FurnitureFrontSection';

const PANEL_PICK_LABELS = {
  'panel-left': 'Lateral izquierdo',
  'panel-right': 'Lateral derecho',
  'panel-bottom': 'Base',
  'panel-top': 'Tapa',
} as const;

type Props = {
  module: FurnitureModule;
  showPositionFields?: boolean;
};

const EMPTY_HARDWARE_CONFIG: HardwareConfig = { hingeId: null, slideFamily: null, handleId: null };

const HARDWARE_SELECT_CLASS =
  'w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none ring-accent ring-offset-2 transition focus:ring-2';

type DimFields = { w: string; h: string; d: string; t: string; posX: string; posZ: string };

function convertDimStrings(
  fields: DimFields,
  from: DimensionDisplayUnit,
  to: DimensionDisplayUnit,
): DimFields {
  if (from === to) return fields;
  const next: DimFields = { ...fields };
  (['w', 'h', 'd', 't', 'posX', 'posZ'] as const).forEach((key) => {
    const m = parseDimensionInput(fields[key], from);
    if (!Number.isFinite(m)) return;
    next[key] = formatMetersForDisplay(m, to);
  });
  return next;
}

type MaterialSelectProps = {
  label: string;
  value: string | undefined;
  onChange: (materialId: string | null) => void;
  allowInherit?: boolean;
  /** Texto de la opción que hereda (por defecto, «Predeterminado del mueble»). */
  inheritLabel?: string;
};

/** Acabados del cuerpo: solo tableros de cuerpo (no la trasera fina) más el actual, si no lo es. */
function MaterialOptions({ selectedId }: { selectedId?: string }) {
  const materials = useAppStore((s) => s.materials);
  const body = materials.filter((m) => isBodyBoard(m) || m.id === selectedId);
  const list = body.length > 0 ? body : materials;
  return (
    <>
      {list.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name} — {formatArs(Number(m.price))}/m²
        </option>
      ))}
    </>
  );
}

function MaterialSwatch({ materialId }: { materialId: string | undefined }) {
  const color = useAppStore((s) => s.materials.find((m) => m.id === materialId)?.color);
  if (!color) return null;
  return (
    <span
      className="mt-1 inline-block h-3 w-6 rounded border border-surface-border"
      style={{ backgroundColor: color }}
    />
  );
}

function MaterialSelect({
  label,
  value,
  onChange,
  allowInherit = true,
  inheritLabel = 'Predeterminado del mueble',
}: MaterialSelectProps) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</span>
      <select
        className="w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none ring-accent ring-offset-2 transition focus:ring-2"
        value={value ?? ''}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === '' && allowInherit ? null : v || null);
        }}
      >
        {allowInherit ? <option value="">{inheritLabel}</option> : null}
        <MaterialOptions selectedId={value} />
      </select>
      <MaterialSwatch materialId={value} />
    </label>
  );
}

export function FurnitureConfigPanel({ module, showPositionFields = true }: Props) {
  const updateFurnitureModule = useAppStore((s) => s.updateFurnitureModule);
  const removeFurnitureModule = useAppStore((s) => s.removeFurnitureModule);
  const selectModule = useAppStore((s) => s.selectModule);
  const dimensionDisplayUnit = useAppStore((s) => s.dimensionDisplayUnit);
  const setDimensionDisplayUnit = useAppStore((s) => s.setDimensionDisplayUnit);
  const furniturePick = useAppStore((s) => s.furniturePick);
  const setFurniturePick = useAppStore((s) => s.setFurniturePick);
  const addCompartmentToModule = useAppStore((s) => s.addCompartmentToModule);
  const removeCompartmentFromModule = useAppStore((s) => s.removeCompartmentFromModule);
  const addShelfToModule = useAppStore((s) => s.addShelfToModule);
  const removeShelfFromModule = useAppStore((s) => s.removeShelfFromModule);
  const deleteFurniturePickTarget = useAppStore((s) => s.deleteFurniturePickTarget);
  const addShelfMidInSectionInModule = useAppStore((s) => s.addShelfMidInSectionInModule);
  const updateCompartmentWidth = useAppStore((s) => s.updateCompartmentWidth);
  const updateShelfHeightInModule = useAppStore((s) => s.updateShelfHeightInModule);
  const setSectionHeightInModule = useAppStore((s) => s.setSectionHeightInModule);

  const catalog = useAppStore(selectFurnitureCatalog);
  const mc = module.materialConfig ?? defaultMaterialConfig(catalog);

  const setDefaultMaterial = (id: string) => {
    updateFurnitureModule(module.id, {
      materialConfig: { ...mc, defaultMaterialId: id },
    });
  };

  /** Cambia solo el tapacanto por defecto, sobre el mueble vigente y conservando las excepciones. */
  const setDefaultEdgeBanding = (id: string | null) => {
    const current = useAppStore.getState().furnitureModules.find((m) => m.id === module.id);
    if (!current) return;
    const cfg = current.edgeConfig ?? DEFAULT_EDGE_CONFIG;
    updateFurnitureModule(module.id, { edgeConfig: { ...cfg, defaultEdgeBandingId: id } });
  };

  const hardwareCfg = module.hardwareConfig ?? EMPTY_HARDWARE_CONFIG;
  const hinges = useMemo(() => catalog.hardware.filter((h) => h.kind === 'hinge'), [catalog]);
  const handles = useMemo(() => catalog.hardware.filter((h) => h.kind === 'handle'), [catalog]);
  const slideOptions = useMemo(() => slideFamilyOptions(catalog), [catalog]);

  /** Cambia una parte de los herrajes sobre el mueble vigente, sin pisar el resto. */
  const setHardware = (partial: Partial<HardwareConfig>) => {
    const current = useAppStore.getState().furnitureModules.find((m) => m.id === module.id);
    if (!current) return;
    updateFurnitureModule(module.id, {
      hardwareConfig: { ...(current.hardwareConfig ?? EMPTY_HARDWARE_CONFIG), ...partial },
    });
  };

  const setPanelOverride = (panelKey: string, materialId: string | null) => {
    const panels = { ...mc.overrides.panels };
    if (!materialId) delete panels[panelKey];
    else panels[panelKey] = materialId;
    updateFurnitureModule(module.id, {
      materialConfig: { ...mc, overrides: { ...mc.overrides, panels } },
    });
  };

  const setShelfOverride = (shelfPanelId: string, materialId: string | null) => {
    const shelves = { ...mc.overrides.shelves };
    if (!materialId) delete shelves[shelfPanelId];
    else shelves[shelfPanelId] = materialId;
    updateFurnitureModule(module.id, {
      materialConfig: { ...mc, overrides: { ...mc.overrides, shelves } },
    });
  };

  /** Acabado de todos los frentes; `null` = igual que el cuerpo. */
  const setFrontsMaterial = (materialId: string | null) => {
    const { frontsMaterialId: _prev, ...rest } = mc;
    updateFurnitureModule(module.id, {
      materialConfig: materialId ? { ...rest, frontsMaterialId: materialId } : rest,
    });
  };

  const setFrontOverride = (panelId: string, materialId: string | null) => {
    const fronts = { ...(mc.overrides.fronts ?? {}) };
    if (!materialId) delete fronts[panelId];
    else fronts[panelId] = materialId;
    updateFurnitureModule(module.id, {
      materialConfig: { ...mc, overrides: { ...mc.overrides, fronts } },
    });
  };

  const setCompartmentOverride = (compartmentKey: string, materialId: string | null) => {
    const compartments = { ...mc.overrides.compartments };
    if (!materialId) delete compartments[compartmentKey];
    else compartments[compartmentKey] = materialId;
    updateFurnitureModule(module.id, {
      materialConfig: { ...mc, overrides: { ...mc.overrides, compartments } },
    });
  };

  const activePick: FurniturePick | null =
    furniturePick.moduleId === module.id ? furniturePick.pick : null;

  const canDeletePick = useMemo(() => {
    if (
      !activePick ||
      activePick.type === 'module' ||
      activePick.type === 'panel' ||
      activePick.type === 'front'
    ) {
      return false;
    }
    if (activePick.type === 'compartment') return module.compartments.length > 1;
    if (activePick.type === 'divider') {
      return (
        module.compartments.length > 1 &&
        activePick.boundaryIndex + 1 < module.compartments.length
      );
    }
    if (activePick.type === 'shelf' || activePick.type === 'section') {
      const c = module.compartments.find((x) => x.id === activePick.compartmentId);
      return (c?.sections?.length ?? 0) > 1;
    }
    return false;
  }, [activePick, module.compartments]);

  const shelfSplitHints = useMemo(() => {
    if (activePick?.type !== 'shelf') return { below: false, above: false };
    const c = module.compartments.find((x) => x.id === activePick.compartmentId);
    if (!c?.sections?.length) return { below: false, above: false };
    const b = activePick.boundaryIndex;
    const hBelow = c.sections[b]?.height ?? 0;
    const hAbove = c.sections[b + 1]?.height ?? 0;
    return {
      below: hBelow >= 2 * MIN_SECTION_HEIGHT_M - 1e-9,
      above: hAbove >= 2 * MIN_SECTION_HEIGHT_M - 1e-9,
    };
  }, [activePick, module.compartments]);

  const canSplitActiveSectionMid = useMemo(() => {
    if (activePick?.type !== 'section') return false;
    const c = module.compartments.find((x) => x.id === activePick.compartmentId);
    const h = c?.sections?.[activePick.sectionIndex]?.height ?? 0;
    return h >= 2 * MIN_SECTION_HEIGHT_M - 1e-9;
  }, [activePick, module.compartments]);

  const [w, setW] = useState(String(module.width));
  const [h, setH] = useState(String(module.height));
  const [d, setD] = useState(String(module.depth));
  const [t, setT] = useState(String(module.thickness));
  const [compWidth, setCompWidth] = useState('');
  const [shelfJointY, setShelfJointY] = useState('');
  const [sectionHeight, setSectionHeight] = useState('');
  const [posX, setPosX] = useState(String(module.posX));
  const [posZ, setPosZ] = useState(String(module.posZ));

  const skipDebounce = useRef(true);

  useEffect(() => {
    skipDebounce.current = true;
    setW(formatMetersForDisplay(module.width, dimensionDisplayUnit));
    setH(formatMetersForDisplay(module.height, dimensionDisplayUnit));
    setD(formatMetersForDisplay(module.depth, dimensionDisplayUnit));
    setT(formatMetersForDisplay(module.thickness, dimensionDisplayUnit));
    setPosX(formatMetersForDisplay(module.posX, dimensionDisplayUnit));
    setPosZ(formatMetersForDisplay(module.posZ, dimensionDisplayUnit));
  }, [
    module.id,
    module.width,
    module.height,
    module.depth,
    module.thickness,
    module.posX,
    module.posZ,
  ]);

  useEffect(() => {
    if (activePick?.type === 'compartment') {
      const c = module.compartments.find((x) => x.id === activePick.compartmentId);
      setCompWidth(c ? formatMetersForDisplay(c.width, dimensionDisplayUnit) : '');
    } else {
      setCompWidth('');
    }
  }, [activePick, module.compartments, module.id, dimensionDisplayUnit]);

  useEffect(() => {
    if (activePick?.type === 'shelf') {
      const c = module.compartments.find((x) => x.id === activePick.compartmentId);
      const { yMin } = innerVerticalShelfBounds(module);
      const yJoint =
        c && c.sections?.length
          ? boundaryFloorY(c.sections, activePick.boundaryIndex, yMin)
          : 0;
      setShelfJointY(formatMetersForDisplay(yJoint, dimensionDisplayUnit));
    } else {
      setShelfJointY('');
    }
  }, [activePick, module.compartments, module.id, module.height, module.thickness, dimensionDisplayUnit]);

  useEffect(() => {
    if (activePick?.type === 'section') {
      const c = module.compartments.find((x) => x.id === activePick.compartmentId);
      const sec = c?.sections[activePick.sectionIndex];
      setSectionHeight(sec ? formatMetersForDisplay(sec.height, dimensionDisplayUnit) : '');
    } else {
      setSectionHeight('');
    }
  }, [activePick, module.compartments, module.id, dimensionDisplayUnit]);

  const applyDims = useCallback(() => {
    const width = parseDimensionInput(w, dimensionDisplayUnit);
    const height = parseDimensionInput(h, dimensionDisplayUnit);
    const depth = parseDimensionInput(d, dimensionDisplayUnit);
    const thickness = parseDimensionInput(t, dimensionDisplayUnit);
    const px = parseDimensionInput(posX, dimensionDisplayUnit);
    const pz = parseDimensionInput(posZ, dimensionDisplayUnit);
    if (![width, height, depth, thickness].every((n) => Number.isFinite(n))) return;
    if (showPositionFields && (!Number.isFinite(px) || !Number.isFinite(pz))) return;
    updateFurnitureModule(module.id, {
      width,
      height,
      depth,
      thickness,
      ...(showPositionFields ? { posX: px, posZ: pz } : {}),
    });
  }, [
    w,
    h,
    d,
    t,
    posX,
    posZ,
    module.id,
    updateFurnitureModule,
    showPositionFields,
    dimensionDisplayUnit,
  ]);

  useEffect(() => {
    if (skipDebounce.current) {
      skipDebounce.current = false;
      return;
    }
    const id = window.setTimeout(() => applyDims(), 400);
    return () => window.clearTimeout(id);
  }, [w, h, d, t, posX, posZ, module.id, applyDims]);

  const onToggleUnit = () => {
    const next: DimensionDisplayUnit = dimensionDisplayUnit === 'm' ? 'mm' : 'm';
    const conv = convertDimStrings(
      { w, h, d, t, posX, posZ },
      dimensionDisplayUnit,
      next,
    );
    setW(conv.w);
    setH(conv.h);
    setD(conv.d);
    setT(conv.t);
    setPosX(conv.posX);
    setPosZ(conv.posZ);
    setDimensionDisplayUnit(next);
  };

  const dimSuffix = dimensionDisplayUnit === 'mm' ? 'mm' : 'm';
  const tpl = getFurnitureTemplate(module.type);

  const selectedCompartmentId =
    activePick?.type === 'compartment' ? activePick.compartmentId : null;
  const selectedShelfPanelId =
    activePick?.type === 'shelf'
      ? shelfPanelFullId(activePick.compartmentId, activePick.boundaryIndex)
      : null;
  const selectedSectionKey =
    activePick?.type === 'section'
      ? `${activePick.compartmentId}:s${activePick.sectionIndex}`
      : null;

  const separatorPanelKey = useMemo(() => {
    if (activePick?.type !== 'divider') return null;
    return `separator-${activePick.boundaryIndex + 1}`;
  }, [activePick]);

  const selectedFrontPanelId = activePick?.type === 'front' ? activePick.panelId : null;

  /** Vano al que se le editan los frentes: el elegido o el de la sección elegida. */
  const frontsCompartmentId =
    activePick?.type === 'compartment' || activePick?.type === 'section'
      ? activePick.compartmentId
      : null;

  const warnings = useMemo(() => furnitureWarnings(module, catalog), [module, catalog]);

  /** Pieza elegida con cantos editables: lado, base, tapa, tabique, balda o frente. */
  const pieceEdgesPanelId =
    activePick?.type === 'panel'
      ? activePick.panelId
      : (separatorPanelKey ?? selectedShelfPanelId ?? selectedFrontPanelId);

  const applyCompartmentWidth = () => {
    if (!selectedCompartmentId) return;
    const val = parseDimensionInput(compWidth, dimensionDisplayUnit);
    if (!Number.isFinite(val)) return;
    updateCompartmentWidth(module.id, selectedCompartmentId, val);
  };

  const applyShelfJointY = () => {
    if (activePick?.type !== 'shelf') return;
    const val = parseDimensionInput(shelfJointY, dimensionDisplayUnit);
    if (!Number.isFinite(val)) return;
    updateShelfHeightInModule(
      module.id,
      activePick.compartmentId,
      activePick.boundaryIndex,
      val,
    );
  };

  const applySectionHeightField = () => {
    if (activePick?.type !== 'section') return;
    const val = parseDimensionInput(sectionHeight, dimensionDisplayUnit);
    if (!Number.isFinite(val)) return;
    setSectionHeightInModule(module.id, activePick.compartmentId, activePick.sectionIndex, val);
  };

  return (
    <div data-furniture-config-panel className="rounded-xl border border-surface-border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">Estructura</h3>
          <p className="mt-0.5 text-[11px] text-ink-muted">{tpl.name}</p>
        </div>
        <Button type="button" variant="ghost" className="shrink-0 text-xs" onClick={() => selectModule(null)}>
          Cerrar
        </Button>
      </div>

      <p className="mb-3 text-[11px] leading-relaxed text-ink-muted">
        Clic en vanos, tabiques o baldas en 3D. Mín. vano {Math.round(MIN_COMPARTMENT_WIDTH_M * 1000)}&nbsp;mm.
        Arrastra tabiques o baldas para ajustar. En la vista 2D, un clic en el borde del mueble
        elige laterales, base y tapa para decidir su tapacanto.
      </p>

      {warnings.length > 0 ? (
        <ul
          data-furniture-warnings
          role="status"
          className="mb-3 space-y-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900"
        >
          {warnings.map((w, i) => (
            <li key={`${w.code}-${w.panelId ?? w.compartmentId ?? i}`}>{w.message}</li>
          ))}
        </ul>
      ) : null}

      <div className="mb-3 rounded-lg border border-surface-border bg-white p-3">
        <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">Material global</div>
        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Acabado por defecto
          </span>
          <select
            className="w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none ring-accent ring-offset-2 transition focus:ring-2"
            value={mc.defaultMaterialId}
            onChange={(e) => setDefaultMaterial(e.target.value)}
          >
            <MaterialOptions selectedId={mc.defaultMaterialId} />
          </select>
          <MaterialSwatch materialId={mc.defaultMaterialId} />
        </label>
        <div className="mt-2">
          <MaterialSelect
            label="Acabado de frentes"
            value={mc.frontsMaterialId}
            inheritLabel="Igual que el cuerpo"
            onChange={setFrontsMaterial}
          />
        </div>
        <label className="mt-2 block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Tapacanto por defecto
          </span>
          <select
            className="w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none ring-accent ring-offset-2 transition focus:ring-2"
            value={module.edgeConfig?.defaultEdgeBandingId ?? ''}
            onChange={(e) => setDefaultEdgeBanding(e.target.value || null)}
          >
            <option value="">Sin tapacanto</option>
            {catalog.edges.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} — {formatArs(e.pricePerMeter)}/m
              </option>
            ))}
          </select>
        </label>
      </div>

      <div data-hardware-config className="mb-3 rounded-lg border border-surface-border bg-white p-3">
        <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">Herrajes</div>
        <div className="space-y-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Bisagra
            </span>
            <select
              className={HARDWARE_SELECT_CLASS}
              value={hardwareCfg.hingeId ?? ''}
              onChange={(e) => setHardware({ hingeId: e.target.value || null })}
            >
              <option value="">Sin bisagra</option>
              {hinges.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Correderas
            </span>
            <select
              className={HARDWARE_SELECT_CLASS}
              value={hardwareCfg.slideFamily ?? ''}
              onChange={(e) => setHardware({ slideFamily: e.target.value || null })}
            >
              <option value="">Sin correderas</option>
              {slideOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Manija
            </span>
            <select
              className={HARDWARE_SELECT_CLASS}
              value={hardwareCfg.handleId ?? ''}
              onChange={(e) => setHardware({ handleId: e.target.value || null })}
            >
              <option value="">Sin manija (uñero)</option>
              {handles.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <FurnitureConstructionSection module={module} />

      <div className="mb-2 rounded-lg bg-surface-muted px-2 py-1.5 text-[11px] text-ink">
        <span className="font-medium">Selección: </span>
        {!activePick || activePick.type === 'module'
          ? 'Mueble (cuerpo)'
          : activePick.type === 'compartment'
            ? `Vano (${module.compartments.findIndex((c) => c.id === activePick.compartmentId) + 1})`
            : activePick.type === 'section'
              ? `Sección (vano ${module.compartments.findIndex((c) => c.id === activePick.compartmentId) + 1}, tramo ${activePick.sectionIndex + 1})`
              : activePick.type === 'shelf'
                ? 'Junta / balda'
                : activePick.type === 'panel'
                  ? PANEL_PICK_LABELS[activePick.panelId]
                  : activePick.type === 'front'
                    ? frontPanelLabel(module, activePick.panelId)
                    : `Tabique ${activePick.boundaryIndex + 1}`}
      </div>

      {pieceEdgesPanelId ? (
        <PieceEdgesSection key={pieceEdgesPanelId} module={module} panelId={pieceEdgesPanelId} />
      ) : null}

      {selectedFrontPanelId ? (
        <div className="mb-3 rounded-lg border border-surface-border p-3">
          <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">
            {frontPanelLabel(module, selectedFrontPanelId)}
          </div>
          <MaterialSelect
            label="Material de la pieza"
            value={mc.overrides.fronts?.[selectedFrontPanelId]}
            inheritLabel="Predeterminado de los frentes"
            onChange={(id) => setFrontOverride(selectedFrontPanelId, id)}
          />
        </div>
      ) : null}

      {activePick &&
      activePick.type !== 'module' &&
      activePick.type !== 'panel' &&
      activePick.type !== 'front' ? (
        <div className="mb-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="danger"
            className="text-xs"
            disabled={!canDeletePick}
            title="Vano: quita columna. Tabique: fusiona con la derecha. Balda/tramo: une huecos verticales."
            onClick={() => deleteFurniturePickTarget(module.id)}
          >
            Eliminar selección
          </Button>
        </div>
      ) : null}

      {activePick?.type === 'compartment' && selectedCompartmentId ? (
        <div className="mb-3 rounded-lg border border-surface-border p-3">
          <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">Vano</div>
          <MaterialSelect
            label="Material interior (vano)"
            value={mc.overrides.compartments[selectedCompartmentId]}
            onChange={(id) => setCompartmentOverride(selectedCompartmentId, id)}
          />
          <TextField
            label={`Ancho vano (${dimSuffix})`}
            value={compWidth}
            onChange={(e) => setCompWidth(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="ghost" className="text-xs" onClick={applyCompartmentWidth}>
              Aplicar ancho
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-xs"
              onClick={() => addShelfToModule(module.id, selectedCompartmentId)}
            >
              Añadir balda
            </Button>
            <Button
              type="button"
              variant="danger"
              className="text-xs"
              onClick={() => removeCompartmentFromModule(module.id, selectedCompartmentId)}
            >
              Quitar vano
            </Button>
          </div>
        </div>
      ) : null}

      {activePick?.type === 'section' && selectedSectionKey ? (
        <div className="mb-3 rounded-lg border border-surface-border p-3">
          <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">Sección (hueco)</div>
          <MaterialSelect
            label="Material interior (esta sección)"
            value={mc.overrides.compartments[selectedSectionKey]}
            onChange={(id) => setCompartmentOverride(selectedSectionKey, id)}
          />
          <TextField
            label={`Alto del hueco (${dimSuffix})`}
            value={sectionHeight}
            onChange={(e) => setSectionHeight(e.target.value)}
            hint="Altura útil entre juntas"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="ghost" className="text-xs" onClick={applySectionHeightField}>
              Aplicar alto
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-xs"
              onClick={() => addShelfToModule(module.id, activePick.compartmentId)}
            >
              Añadir balda (tramo más alto)
            </Button>
            {canSplitActiveSectionMid ? (
              <Button
                type="button"
                variant="ghost"
                className="text-xs"
                onClick={() =>
                  addShelfMidInSectionInModule(
                    module.id,
                    activePick.compartmentId,
                    activePick.sectionIndex,
                  )
                }
              >
                Partir este tramo (mitad)
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {frontsCompartmentId ? (
        <FurnitureFrontSection
          key={frontsCompartmentId}
          module={module}
          compartmentId={frontsCompartmentId}
        />
      ) : null}

      {activePick?.type === 'shelf' && selectedShelfPanelId ? (
        <div className="mb-3 rounded-lg border border-surface-border p-3">
          <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">Junta horizontal</div>
          <div className="mb-3">
            <MaterialSelect
              label="Material de la balda"
              value={mc.overrides.shelves[selectedShelfPanelId]}
              onChange={(id) => setShelfOverride(selectedShelfPanelId, id)}
            />
          </div>
          <TextField
            label={`Cota Y de la junta (${dimSuffix})`}
            value={shelfJointY}
            onChange={(e) => setShelfJointY(e.target.value)}
            hint="Desde el suelo del mueble, eje Y local"
          />
          <div className="mt-2 flex gap-2">
            <Button type="button" variant="ghost" className="text-xs" onClick={applyShelfJointY}>
              Aplicar cota
            </Button>
            <Button
              type="button"
              variant="danger"
              className="text-xs"
              onClick={() =>
                removeShelfFromModule(
                  module.id,
                  activePick.compartmentId,
                  activePick.boundaryIndex,
                )
              }
            >
              Quitar balda
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2 border-t border-surface-border pt-2">
            <span className="w-full text-[10px] font-medium uppercase text-ink-muted">
              Subdividir junta (nuevo tramo)
            </span>
            <Button
              type="button"
              variant="ghost"
              className="text-xs"
              disabled={!shelfSplitHints.below}
              onClick={() =>
                addShelfMidInSectionInModule(
                  module.id,
                  activePick.compartmentId,
                  activePick.boundaryIndex,
                )
              }
            >
              Partir hueco inferior
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-xs"
              disabled={!shelfSplitHints.above}
              onClick={() =>
                addShelfMidInSectionInModule(
                  module.id,
                  activePick.compartmentId,
                  activePick.boundaryIndex + 1,
                )
              }
            >
              Partir hueco superior
            </Button>
          </div>
        </div>
      ) : null}

      {activePick?.type === 'divider' && separatorPanelKey ? (
        <div className="mb-3 rounded-lg border border-dashed border-teal-600/40 bg-teal-50/50 px-3 py-2 text-[11px] text-teal-900">
          <p className="mb-2">
            Tabique vertical: arrastra en 2D/3D para repartir anchos. «Eliminar selección» fusiona el vano derecho
            en el izquierdo.
          </p>
          <MaterialSelect
            label="Material del tabique"
            value={mc.overrides.panels[separatorPanelKey]}
            onChange={(id) => setPanelOverride(separatorPanelKey, id)}
          />
        </div>
      ) : null}

      {activePick?.type === 'module' ? (
        <div className="mb-3 rounded-lg border border-surface-border p-3">
          <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">Carcasa (opcional)</div>
          <p className="mb-2 text-[10px] text-ink-muted">
            Sustituye el acabado por pieza. Si no eliges, se usa el material global.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <MaterialSelect
              label="Lateral izquierdo"
              value={mc.overrides.panels['panel-left']}
              onChange={(id) => setPanelOverride('panel-left', id)}
            />
            <MaterialSelect
              label="Lateral derecho"
              value={mc.overrides.panels['panel-right']}
              onChange={(id) => setPanelOverride('panel-right', id)}
            />
            <MaterialSelect
              label="Tapa"
              value={mc.overrides.panels['panel-top']}
              onChange={(id) => setPanelOverride('panel-top', id)}
            />
            <MaterialSelect
              label="Base"
              value={mc.overrides.panels['panel-bottom']}
              onChange={(id) => setPanelOverride('panel-bottom', id)}
            />
          </div>
        </div>
      ) : null}

      <div className="mb-2 flex flex-wrap gap-2">
        <Button type="button" variant="ghost" className="text-xs" onClick={() => addCompartmentToModule(module.id)}>
          Añadir vano
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="text-xs"
          onClick={() => setFurniturePick({ type: 'module' })}
        >
          Seleccionar cuerpo
        </Button>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <div className="text-[10px] font-bold uppercase tracking-wide text-ink-muted">Dimensiones cuerpo</div>
        <button
          type="button"
          onClick={onToggleUnit}
          className="rounded-md border border-surface-border bg-surface-muted px-2 py-1 text-[11px] font-medium text-ink hover:bg-white"
          title="Alternar metros / milímetros"
        >
          {dimensionDisplayUnit === 'm' ? 'm' : 'mm'} ↔ {dimensionDisplayUnit === 'm' ? 'mm' : 'm'}
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <TextField label={`Ancho (${dimSuffix})`} value={w} onChange={(e) => setW(e.target.value)} />
        <TextField label={`Alto (${dimSuffix})`} value={h} onChange={(e) => setH(e.target.value)} />
        <TextField label={`Fondo (${dimSuffix})`} value={d} onChange={(e) => setD(e.target.value)} />
        <TextField label={`Espesor (${dimSuffix})`} value={t} onChange={(e) => setT(e.target.value)} />
      </div>

      {showPositionFields ? (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <TextField label={`Pos. X (${dimSuffix})`} value={posX} onChange={(e) => setPosX(e.target.value)} />
          <TextField label={`Pos. Z (${dimSuffix})`} value={posZ} onChange={(e) => setPosZ(e.target.value)} />
        </div>
      ) : null}

      <div className="mt-4 flex flex-col gap-2">
        <Button type="button" variant="ghost" className="w-full text-xs" onClick={applyDims}>
          Aplicar dimensiones ahora
        </Button>
        <Button
          type="button"
          variant="danger"
          className="w-full text-xs"
          onClick={() => removeFurnitureModule(module.id)}
        >
          Eliminar mueble
        </Button>
      </div>
    </div>
  );
}
