import { useMemo, useState } from 'react';
import type { EdgeSide, FurnitureModule } from '@core/types';
import { DEFAULT_EDGE_CONFIG, EDGE_SIDES } from '@core/types';
import type { PanelRole } from '@core/geometry';
import { resolvePanelEdges, setPanelEdge } from '@core/edges';
import { buildCutList } from '@core/cutList';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import { frontKindOfPanel } from '@/lib/frontPanels';
import { formatArs } from '@/lib/formatMoney';
import { formatMetersForDisplay } from '@/lib/dimensionInput';
import { useAppStore } from '@/store/useAppStore';

type Props = {
  module: FurnitureModule;
  /** Id de la pieza: panel-left, separator-1, shelf-b0-<cid>… */
  panelId: string;
};

const VARIOS = '__varios__';

function roleForPanelId(panelId: string, module: FurnitureModule): PanelRole | null {
  switch (panelId) {
    case 'panel-left':
      return 'sideLeft';
    case 'panel-right':
      return 'sideRight';
    case 'panel-bottom':
      return 'bottom';
    case 'panel-top':
      return 'top';
    default:
      break;
  }
  if (/^separator-\d+$/.test(panelId)) return 'divider';
  if (/^shelf-b\d+-.+$/.test(panelId)) return 'shelf';
  const frontKind = frontKindOfPanel(module, panelId);
  if (frontKind === 'door') return 'door';
  if (frontKind === 'drawer') return 'drawerFront';
  return null;
}

/** Nombre de cada lado: en laterales y tabiques los extremos son abajo/arriba. */
function sideLabel(side: EdgeSide, role: PanelRole): string {
  // En un frente el largo es el ancho de la pieza: L1 queda abajo y L2 arriba.
  if (role === 'door' || role === 'drawerFront') {
    return { L1: 'L1 · Abajo', L2: 'L2 · Arriba', A1: 'A1 · Izquierda', A2: 'A2 · Derecha' }[side];
  }
  if (side === 'L1') return 'L1 · Frente';
  if (side === 'L2') return 'L2 · Atrás';
  const vertical = role === 'sideLeft' || role === 'sideRight' || role === 'divider';
  if (side === 'A1') return vertical ? 'A1 · Abajo' : 'A1 · Izquierda';
  return vertical ? 'A2 · Arriba' : 'A2 · Derecha';
}

/** Cantos de una pieza: qué lados llevan tapacanto, de qué tipo, y sus medidas final y de corte. */
export function PieceEdgesSection({ module, panelId }: Props) {
  const catalog = useAppStore(selectFurnitureCatalog);
  const unit = useAppStore((s) => s.dimensionDisplayUnit);
  const updateFurnitureModule = useAppStore((s) => s.updateFurnitureModule);
  const role = roleForPanelId(panelId, module);
  /** Último tipo elegido para esta pieza cuando no hay ningún lado con canto. */
  const [remembered, setRemembered] = useState<string | null>(null);

  const piece = useMemo(
    () => buildCutList(module, catalog).find((p) => p.panelId === panelId),
    [module, catalog, panelId],
  );

  if (!role) return null;
  const empty = catalog.edges.length === 0;
  const edges = resolvePanelEdges(module, { id: panelId, role }, catalog);
  const bandedIds = Array.from(
    new Set(EDGE_SIDES.map((s) => edges[s]).filter((v): v is string => v !== null)),
  );

  const fallbackId =
    (remembered && catalog.edges.some((e) => e.id === remembered) ? remembered : null) ??
    module.edgeConfig?.defaultEdgeBandingId ??
    catalog.edges[0]?.id ??
    '';
  const selectValue = bandedIds.length > 1 ? VARIOS : (bandedIds[0] ?? fallbackId);

  /** Aplica el cambio sobre el mueble vigente del store, para no perder clics seguidos. */
  const applyEdges = (fn: (current: Record<EdgeSide, string | null>) => Partial<Record<EdgeSide, string | null>>) => {
    const state = useAppStore.getState();
    const current = state.furnitureModules.find((m) => m.id === module.id);
    if (!current) return;
    const ref = { id: panelId, role };
    const resolved = resolvePanelEdges(current, ref, selectFurnitureCatalog(state));
    let cfg = current.edgeConfig ?? DEFAULT_EDGE_CONFIG;
    for (const [side, id] of Object.entries(fn(resolved)) as [EdgeSide, string | null][]) {
      cfg = setPanelEdge(cfg, ref, side, id);
    }
    updateFurnitureModule(module.id, { edgeConfig: cfg });
  };

  const onToggle = (side: EdgeSide, checked: boolean) => {
    if (!checked) {
      applyEdges(() => ({ [side]: null }));
      return;
    }
    const id = selectValue === VARIOS ? fallbackId : selectValue;
    if (!id) return;
    applyEdges(() => ({ [side]: id }));
  };

  const onType = (id: string) => {
    if (id === VARIOS || id === '') return;
    setRemembered(id);
    applyEdges((cur) => {
      const out: Partial<Record<EdgeSide, string | null>> = {};
      for (const s of EDGE_SIDES) if (cur[s] !== null) out[s] = id;
      return out;
    });
  };

  const fmt = (m: number) => formatMetersForDisplay(m, unit);
  const suffix = unit === 'mm' ? ' mm' : ' m';

  return (
    <div data-piece-edges className="mb-3 rounded-lg border border-surface-border p-3">
      <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">
        Cantos{piece ? ` · ${piece.label}` : ''}
      </div>

      {empty ? (
        <p className="text-[11px] text-ink-muted">
          No hay tapacantos cargados. Ejecutá npm run prisma:seed en el backend.
        </p>
      ) : null}

      <div className="mb-2 grid grid-cols-2 gap-1">
        {EDGE_SIDES.map((side) => (
          <label key={side} className="flex items-center gap-1.5 text-xs text-ink">
            <input
              type="checkbox"
              disabled={empty}
              checked={edges[side] !== null}
              onChange={(e) => onToggle(side, e.target.checked)}
            />
            {sideLabel(side, role)}
          </label>
        ))}
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
          Tipo de tapacanto
        </span>
        <select
          className="w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none ring-accent ring-offset-2 transition focus:ring-2"
          disabled={empty}
          value={selectValue}
          onChange={(e) => onType(e.target.value)}
        >
          {bandedIds.length > 1 ? (
            <option value={VARIOS} disabled>
              Varios
            </option>
          ) : null}
          {catalog.edges.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} — {formatArs(e.pricePerMeter)}/m
            </option>
          ))}
        </select>
      </label>

      {piece ? (
        <div data-piece-measures className="mt-2 space-y-0.5 text-[11px] text-ink-muted">
          <div>
            Final: {fmt(piece.finishedLengthM)} × {fmt(piece.finishedWidthM)}
            {suffix}
          </div>
          <div>
            Corte: {fmt(piece.lengthM)} × {fmt(piece.widthM)}
            {suffix}
          </div>
        </div>
      ) : null}
    </div>
  );
}
