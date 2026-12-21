import { useMemo } from 'react';
import type { FurnitureModule } from '@core/types';
import { calculateFurnitureCost, roundMoney, type FurnitureCost } from '@core/cost';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import { formatArs } from '@/lib/formatMoney';
import { Button } from '@/components/Button';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  modules: FurnitureModule[];
  selectedModuleId: string | null;
};

/** Subtotales de baldas y de paneles (resto de piezas) de un costo. */
function splitCost(c: FurnitureCost): {
  panels: number;
  shelves: number;
  edges: number;
  hardware: number;
} {
  // Tapacantos y herrajes van aparte: no son ni paneles ni baldas. Las piezas de las cajas
  // de cajón son tableros y suman en paneles.
  const board = c.lines.filter((l) => l.kind === 'board');
  const sum = (xs: { cost: number }[]): number => xs.reduce((s, l) => s + l.cost, 0);
  return {
    panels: sum(board.filter((l) => l.role !== 'shelf')),
    shelves: sum(board.filter((l) => l.role === 'shelf')),
    edges: sum(c.lines.filter((l) => l.kind === 'edge')),
    hardware: sum(c.lines.filter((l) => l.kind === 'hardware')),
  };
}

export function FurnitureBudgetPanel({ modules, selectedModuleId }: Props) {
  const catalog = useAppStore(selectFurnitureCatalog);
  const quote = useAppStore((s) => s.quote);
  const quoteStatus = useAppStore((s) => s.quoteStatus);
  const refreshQuote = useAppStore((s) => s.refreshQuote);
  const totals = useMemo(() => {
    const selected = selectedModuleId
      ? modules.find((m) => m.id === selectedModuleId) ?? null
      : null;
    const selectedCost = selected ? calculateFurnitureCost(selected, catalog) : null;

    const all = modules.map((m) => calculateFurnitureCost(m, catalog));
    const projectPanels = all.reduce((s, c) => s + splitCost(c).panels, 0);
    const projectShelves = all.reduce((s, c) => s + splitCost(c).shelves, 0);
    const projectEdges = all.reduce((s, c) => s + splitCost(c).edges, 0);
    const projectHardware = all.reduce((s, c) => s + splitCost(c).hardware, 0);
    // Se redondea una sola vez sobre la suma sin redondear: así coincide con el backend.
    const projectTotal = roundMoney(all.reduce((s, c) => s + c.total, 0));

    const selectedSplit = selectedCost ? splitCost(selectedCost) : null;
    return {
      selected,
      selectedCost,
      selectedSplit,
      projectPanels,
      projectShelves,
      projectEdges,
      projectHardware,
      projectTotal,
    };
  }, [modules, catalog, selectedModuleId]);

  return (
    <section className="rounded-xl border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-amber-950 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-900/85">
          Presupuesto
        </h3>
        <div className="flex items-center gap-2 text-[11px] text-amber-900/85">
          {quoteStatus === 'pending' ? <span role="status">Actualizando…</span> : null}
          {quoteStatus === 'error' ? (
            <>
              <span role="status">No se pudo actualizar</span>
              <Button type="button" variant="ghost" onClick={() => void refreshQuote()}>
                Reintentar
              </Button>
            </>
          ) : null}
          <span>
            {modules.length} {modules.length === 1 ? 'mueble' : 'muebles'}
          </span>
        </div>
      </div>

      <div className="mt-2 grid gap-2 text-sm md:grid-cols-2">
        <div className="rounded-lg border border-amber-200/80 bg-white/70 px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900/80">
            Proyecto
          </p>
          <p className="mt-1 flex justify-between text-[12px]">
            <span>Paneles</span>
            <span>{formatArs(totals.projectPanels)}</span>
          </p>
          <p className="flex justify-between text-[12px]">
            <span>Baldas</span>
            <span>{formatArs(totals.projectShelves)}</span>
          </p>
          <p className="flex justify-between text-[12px]">
            <span>Tapacantos</span>
            <span data-budget-edges-total>{formatArs(totals.projectEdges)}</span>
          </p>
          <p className="flex justify-between text-[12px]">
            <span>Herrajes</span>
            <span data-budget-hardware-total>{formatArs(totals.projectHardware)}</span>
          </p>
          <p className="mt-1 flex justify-between border-t border-amber-200/80 pt-1 font-semibold">
            <span>Total</span>
            <span data-budget-preview-total>{formatArs(totals.projectTotal)}</span>
          </p>
          <p className="flex justify-between text-[12px]">
            <span>Presupuesto guardado</span>
            <span data-budget-saved-total>
              {quote ? formatArs(Number(quote.totalPrice)) : '—'}
            </span>
          </p>
        </div>

        <div className="rounded-lg border border-amber-200/80 bg-white/70 px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900/80">
            Mueble seleccionado
          </p>
          {totals.selected && totals.selectedCost && totals.selectedSplit ? (
            <>
              <p className="mt-1 flex justify-between text-[12px]">
                <span>Paneles</span>
                <span>{formatArs(totals.selectedSplit.panels)}</span>
              </p>
              <p className="flex justify-between text-[12px]">
                <span>Baldas</span>
                <span>{formatArs(totals.selectedSplit.shelves)}</span>
              </p>
              <p className="flex justify-between text-[12px]">
                <span>Tapacantos</span>
                <span>{formatArs(totals.selectedSplit.edges)}</span>
              </p>
              <p className="flex justify-between text-[12px]">
                <span>Herrajes</span>
                <span>{formatArs(totals.selectedSplit.hardware)}</span>
              </p>
              <p className="mt-1 flex justify-between border-t border-amber-200/80 pt-1 font-semibold">
                <span>Total</span>
                <span>{formatArs(roundMoney(totals.selectedCost.total))}</span>
              </p>
            </>
          ) : (
            <p className="mt-2 text-[12px] text-amber-900/80">
              Selecciona un mueble para ver su detalle.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

