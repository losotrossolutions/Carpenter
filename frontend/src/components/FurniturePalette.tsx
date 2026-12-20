import { useMemo } from 'react';
import {
  FURNITURE_TEMPLATES,
  PALETTE_CATEGORY_LABELS,
  PALETTE_CATEGORY_ORDER,
  type FurniturePaletteCategory,
  type FurnitureTemplate,
} from '@core/templates';
import type { FurnitureBuilderType } from '@core/types';
import { NO_MATERIALS_MESSAGE } from '@/lib/boardCatalog';
import { useAppStore } from '@/store/useAppStore';

function CabinetGlyph({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="36"
      height="36"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden
    >
      <rect x="6" y="8" width="28" height="26" rx="1" stroke="currentColor" strokeWidth="1.4" />
      <line x1="20" y1="8" x2="20" y2="34" stroke="currentColor" strokeWidth="1" opacity="0.55" />
      <line x1="6" y1="21" x2="34" y2="21" stroke="currentColor" strokeWidth="0.9" opacity="0.4" />
    </svg>
  );
}

function DrawerGlyph({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="36"
      height="36"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden
    >
      <rect x="7" y="7" width="26" height="28" rx="1" stroke="currentColor" strokeWidth="1.4" />
      <rect x="10" y="11" width="20" height="5" rx="0.5" stroke="currentColor" strokeWidth="0.9" opacity="0.65" />
      <rect x="10" y="19" width="20" height="5" rx="0.5" stroke="currentColor" strokeWidth="0.9" opacity="0.65" />
      <rect x="10" y="27" width="20" height="5" rx="0.5" stroke="currentColor" strokeWidth="0.9" opacity="0.65" />
    </svg>
  );
}

function TemplateGlyph({ type }: { type: FurnitureBuilderType }) {
  const cn = 'text-stone-600';
  return type === 'drawer_unit' ? <DrawerGlyph className={cn} /> : <CabinetGlyph className={cn} />;
}

function PaletteItem({ template, disabled }: { template: FurnitureTemplate; disabled: boolean }) {
  const addFurnitureModule = useAppStore((s) => s.addFurnitureModule);
  const wMm = Math.round(template.defaultWidth * 1000);
  const hMm = Math.round(template.defaultHeight * 1000);
  const dMm = Math.round(template.defaultDepth * 1000);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => addFurnitureModule(template.type)}
      className="flex w-full items-start gap-3 rounded-xl border border-surface-border bg-white p-3 text-left shadow-sm transition enabled:hover:border-accent/40 enabled:hover:shadow-md focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-stone-50"
        style={{ color: template.frameColor }}
      >
        <TemplateGlyph type={template.type} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{template.name}</span>
        <span className="mt-0.5 block text-[11px] text-ink-muted">
          {wMm} × {hMm} × {dMm} mm
        </span>
        <span className="mt-1 block text-[10px] text-ink-muted/80">
          Tablero {Math.round(template.defaultThickness * 1000)} mm ·{' '}
          {template.defaultCompartmentCount > 1
            ? `${template.defaultCompartmentCount} vanos`
            : '1 vano'}
          {' · sin baldas (editable)'}
        </span>
      </span>
    </button>
  );
}

type Props = { className?: string };

export function FurniturePalette({ className = '' }: Props) {
  const hasMaterials = useAppStore((s) => s.materials.length > 0);
  const byCategory = useMemo(() => {
    const m = new Map<FurniturePaletteCategory, FurnitureTemplate[]>();
    for (const t of FURNITURE_TEMPLATES) {
      const list = m.get(t.category) ?? [];
      list.push(t);
      m.set(t.category, list);
    }
    return m;
  }, []);

  return (
    <aside
      className={`flex flex-col rounded-xl border border-surface-border bg-[#faf8f5] p-3 ${className}`}
    >
      <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Catálogo</h2>
      <p className="mt-1 text-[11px] leading-snug text-ink-muted">
        Clic para añadir un cuerpo al taller. Cada pieza es un conjunto de tableros paramétricos.
      </p>
      {!hasMaterials && (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] leading-snug text-amber-950"
        >
          {NO_MATERIALS_MESSAGE}
        </p>
      )}
      <div className="mt-3 flex max-h-[min(72vh,560px)] flex-col gap-5 overflow-y-auto pr-0.5">
        {PALETTE_CATEGORY_ORDER.map((cat) => {
          const items = byCategory.get(cat);
          if (!items?.length) return null;
          const meta = PALETTE_CATEGORY_LABELS[cat];
          return (
            <section key={cat}>
              <h3 className="text-[10px] font-bold uppercase tracking-wide text-ink-muted">
                {meta.title}
              </h3>
              <p className="mb-2 text-[10px] text-ink-muted/90">{meta.hint}</p>
              <ul className="flex flex-col gap-2">
                {items.map((t) => (
                  <li key={t.type}>
                    <PaletteItem template={t} disabled={!hasMaterials} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </aside>
  );
}
