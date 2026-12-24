import { useEffect, useRef, useState } from 'react';
import type { FurnitureConstruction, FurnitureModule } from '@core/types';
import { CONSTRUCTION_LIMITS } from '@core/types';
import { resolveConstruction } from '@core/construction';
import { isBodyBoard } from '@core/materials';
import { formatArs } from '@/lib/formatMoney';
import { formatMetersForDisplay, parseDimensionInput } from '@/lib/dimensionInput';
import { useAppStore, type DimensionDisplayUnit } from '@/store/useAppStore';

type Props = {
  module: FurnitureModule;
};

type BackType = FurnitureConstruction['back']['type'];

const BACK_TYPE_LABELS: Record<BackType, string> = {
  none: 'Sin trasera',
  nailed: 'Clavada por detrás',
  grooved: 'En ranura',
};

/** Diferencia máxima (m) entre el espesor escrito y el del material antes de soltar el material. */
const MATERIAL_THICKNESS_TOLERANCE_M = 0.0005;

export const CONTROL_CLASS =
  'w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none ring-accent ring-offset-2 transition focus:ring-2';
export const LABEL_CLASS = 'mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted';

type LimitedFieldProps = {
  /** Deshabilita el campo (p. ej. una zona única no tiene alto editable). */
  disabled?: boolean;
  label: string;
  value: number;
  limits: { min: number; max: number };
  unit: DimensionDisplayUnit;
  onCommit: (value: number) => void;
};

/** Campo de medida con texto local: guarda con debounce solo valores dentro de los límites. */
export function LimitedField({
  label,
  value,
  limits,
  unit,
  onCommit,
  disabled = false,
}: LimitedFieldProps) {
  const [text, setText] = useState(() => formatMetersForDisplay(value, unit));
  const timer = useRef<number | null>(null);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  useEffect(() => {
    setText(formatMetersForDisplay(value, unit));
  }, [value, unit]);

  const cancel = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => cancel, []);

  const inLimits = (m: number) => m >= limits.min - 1e-9 && m <= limits.max + 1e-9;

  const onChange = (next: string) => {
    setText(next);
    cancel();
    const m = parseDimensionInput(next, unit);
    if (!Number.isFinite(m) || !inLimits(m)) return;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (Math.abs(m - value) > 1e-9) onCommitRef.current(m);
    }, 400);
  };

  const settle = () => {
    cancel();
    const m = parseDimensionInput(text, unit);
    if (!Number.isFinite(m)) {
      setText(formatMetersForDisplay(value, unit));
      return;
    }
    const clamped = Math.min(limits.max, Math.max(limits.min, m));
    setText(formatMetersForDisplay(clamped, unit));
    if (Math.abs(clamped - value) > 1e-9) onCommitRef.current(clamped);
  };

  return (
    <label className="block">
      <span className={LABEL_CLASS}>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        className={CONTROL_CLASS}
        disabled={disabled}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        onBlur={settle}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            settle();
          }
        }}
      />
    </label>
  );
}

function ConstructionFields({ module }: Props) {
  const updateFurnitureModule = useAppStore((s) => s.updateFurnitureModule);
  const unit = useAppStore((s) => s.dimensionDisplayUnit);
  const materials = useAppStore((s) => s.materials);
  const construction = resolveConstruction(module);
  const { back, shelves } = construction;
  const suffix = unit === 'mm' ? 'mm' : 'm';

  /** Parte de la construcción vigente en el store, para no pisar otros campos editados antes. */
  const update = (fn: (c: FurnitureConstruction) => FurnitureConstruction) => {
    const current = useAppStore.getState().furnitureModules.find((m) => m.id === module.id);
    if (!current) return;
    updateFurnitureModule(module.id, { construction: fn(resolveConstruction(current)) });
  };

  /** Tableros de trasera, más el elegido si queda fuera de los límites. */
  const backMaterials = materials.filter(
    (m) =>
      m.id === back.materialId ||
      (m.thickness >= CONSTRUCTION_LIMITS.backThickness.min - 1e-9 &&
        m.thickness <= CONSTRUCTION_LIMITS.backThickness.max + 1e-9),
  );
  const selectedBackMaterial = materials.find((m) => m.id === back.materialId);

  const setBackType = (type: BackType) =>
    update((c) => ({ ...c, back: { ...c.back, type } }));

  const setBackThickness = (thickness: number) =>
    update((c) => {
      const mat = materials.find((m) => m.id === c.back.materialId);
      const next = { ...c.back, thickness };
      if (mat && Math.abs(mat.thickness - thickness) > MATERIAL_THICKNESS_TOLERANCE_M) {
        delete next.materialId;
      }
      return { ...c, back: next };
    });

  const setBackMaterial = (materialId: string) =>
    update((c) => {
      const next = { ...c.back };
      const mat = materials.find((m) => m.id === materialId);
      if (!mat) {
        delete next.materialId;
      } else {
        next.materialId = mat.id;
        next.thickness = mat.thickness;
      }
      return { ...c, back: next };
    });

  const setShelfSetback = (frontSetback: number) =>
    update((c) => ({ ...c, shelves: { ...c.shelves, frontSetback } }));

  const setFrontGap = (gap: number) => update((c) => ({ ...c, fronts: { ...c.fronts, gap } }));

  const setDrawerHeightReduction = (heightReduction: number) =>
    update((c) => ({ ...c, drawers: { ...c.drawers, heightReduction } }));

  const setBoxMaterial = (materialId: string | null) =>
    update((c) => {
      const { boxMaterialId: _prev, ...rest } = c.drawers;
      return { ...c, drawers: materialId ? { ...rest, boxMaterialId: materialId } : rest };
    });

  /** Tableros de cuerpo, más el elegido si ya no lo es. */
  const boxMaterials = materials.filter(
    (m) => isBodyBoard(m) || m.id === construction.drawers.boxMaterialId,
  );

  return (
    <div className="space-y-2">
      <label className="block">
        <span className={LABEL_CLASS}>Trasera</span>
        <select
          className={CONTROL_CLASS}
          value={back.type}
          onChange={(e) => setBackType(e.target.value as BackType)}
        >
          {(Object.keys(BACK_TYPE_LABELS) as BackType[]).map((t) => (
            <option key={t} value={t}>
              {BACK_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </label>

      {/* También sin trasera: el fondo de cajón usa este tablero, que queda fijado. */}
      <LimitedField
        label={`Espesor de trasera (${suffix})`}
        value={back.thickness}
        limits={CONSTRUCTION_LIMITS.backThickness}
        unit={unit}
        onCommit={setBackThickness}
      />
      <label className="block">
        <span className={LABEL_CLASS}>Material de la trasera</span>
        <select
          className={CONTROL_CLASS}
          value={back.materialId ?? ''}
          onChange={(e) => setBackMaterial(e.target.value)}
        >
          {back.materialId ? null : <option value="">Predeterminado (según espesor)</option>}
          {backMaterials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} — {formatArs(Number(m.price))}/m²
            </option>
          ))}
        </select>
        {back.type === 'none' ? (
          <span className="mt-1 block text-xs text-ink-muted">
            Sin trasera, este tablero lo usa el fondo de los cajones.
          </span>
        ) : null}
        {selectedBackMaterial ? (
          <span
            className="mt-1 inline-block h-3 w-6 rounded border border-surface-border"
            style={{ backgroundColor: selectedBackMaterial.color }}
          />
        ) : null}
      </label>

      <LimitedField
        label={`Retranqueo de baldas (${suffix})`}
        value={shelves.frontSetback}
        limits={CONSTRUCTION_LIMITS.shelfFrontSetback}
        unit={unit}
        onCommit={setShelfSetback}
      />

      <LimitedField
        label={`Luz de frentes (${suffix})`}
        value={construction.fronts.gap}
        limits={CONSTRUCTION_LIMITS.frontGap}
        unit={unit}
        onCommit={setFrontGap}
      />

      <LimitedField
        label={`Reducción de alto de caja (${suffix})`}
        value={construction.drawers.heightReduction}
        limits={CONSTRUCTION_LIMITS.drawerHeightReduction}
        unit={unit}
        onCommit={setDrawerHeightReduction}
      />

      <label className="block">
        <span className={LABEL_CLASS}>Material de cajas</span>
        <select
          className={CONTROL_CLASS}
          value={construction.drawers.boxMaterialId ?? ''}
          onChange={(e) => setBoxMaterial(e.target.value || null)}
        >
          <option value="">Predeterminado (cuerpo)</option>
          {boxMaterials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} — {formatArs(Number(m.price))}/m²
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function FurnitureConstructionSection({ module }: Props) {
  return (
    <div className="mb-3 rounded-lg border border-surface-border bg-white p-3">
      <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">Construcción</div>
      <ConstructionFields key={module.id} module={module} />
    </div>
  );
}
