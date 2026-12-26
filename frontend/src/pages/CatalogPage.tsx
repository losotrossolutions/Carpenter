import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CatalogBoardsTable } from '@/components/CatalogBoardsTable';
import { CatalogEdgesTable } from '@/components/CatalogEdgesTable';
import { CatalogHardwareTable } from '@/components/CatalogHardwareTable';
import { CatalogSuppliersTable } from '@/components/CatalogSuppliersTable';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { PriceAdjustmentList } from '@/components/PriceAdjustmentList';
import { PriceAdjustmentPanel } from '@/components/PriceAdjustmentPanel';
import { PriceHistoryDialog } from '@/components/PriceHistoryDialog';
import { latestChangeMap } from '@/lib/catalogEditor';
import { errMessage } from '@/lib/errMessage';
import { listLatestPriceChanges } from '@/services/api';
import type { CatalogEntity, PriceChange } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

/** Los proveedores no tienen precios: quedan fuera del ajuste, la selección y el historial. */
type Tab = CatalogEntity | 'supplier';

const TABS: { entity: Tab; label: string }[] = [
  { entity: 'material', label: 'Tableros' },
  { entity: 'edgeBanding', label: 'Tapacantos' },
  { entity: 'hardware', label: 'Herrajes' },
  { entity: 'supplier', label: 'Proveedores' },
];

const noSelection = (): Record<CatalogEntity, Set<string>> => ({
  material: new Set(),
  edgeBanding: new Set(),
  hardware: new Set(),
});

export function CatalogPage() {
  const navigate = useNavigate();
  const materials = useAppStore((s) => s.materials);
  const edgeBandings = useAppStore((s) => s.edgeBandings);
  const hardware = useAppStore((s) => s.hardware);
  const loading = useAppStore((s) => s.loading.catalog || s.loading.suppliers);
  const error = useAppStore((s) => s.error);
  const clearError = useAppStore((s) => s.clearError);
  const loadCatalog = useAppStore((s) => s.loadCatalog);
  const [tab, setTab] = useState<Tab>('material');
  const [selected, setSelected] = useState(noSelection);
  const [latest, setLatest] = useState<Map<string, PriceChange>>(() => new Map());
  const [latestError, setLatestError] = useState<string | null>(null);
  const [history, setHistory] = useState<{
    entity: CatalogEntity;
    id: string;
    name: string;
  } | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [adjustmentsVersion, setAdjustmentsVersion] = useState(0);

  useEffect(() => {
    clearError();
    void loadCatalog();
  }, [clearError, loadCatalog]);

  // Cada cambio del catálogo relee las listas, así que ahí se relee también el último cambio.
  useEffect(() => {
    let cancelled = false;
    listLatestPriceChanges().then(
      (changes) => {
        if (cancelled) return;
        setLatest(latestChangeMap(changes));
        setLatestError(null);
      },
      (e) => {
        if (!cancelled) setLatestError(errMessage(e));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [materials, edgeBandings, hardware]);

  const closeHistory = useCallback(() => setHistory(null), []);

  const tableProps = (entity: CatalogEntity) => ({
    latest,
    selected: selected[entity],
    onToggle: (id: string) =>
      setSelected((s) => {
        const next = new Set(s[entity]);
        if (!next.delete(id)) next.add(id);
        return { ...s, [entity]: next };
      }),
    onHistory: (id: string, name: string) => setHistory({ entity, id, name }),
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Catálogo</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Tableros, tapacantos y herrajes con sus precios, y sus proveedores.
          </p>
        </div>
        <button
          type="button"
          className="text-sm text-accent hover:text-accent-hover"
          // La primera entrada del historial no tiene a dónde volver.
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
        >
          Volver
        </button>
      </header>

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}
      {latestError ? (
        <p className="text-sm text-red-600" role="alert">
          No se pudo leer el último cambio de precio: {latestError}
        </p>
      ) : null}

      {tab !== 'supplier' ? (
        <>
          <Button variant="ghost" aria-expanded={adjusting} onClick={() => setAdjusting((v) => !v)}>
            Actualizar precios
          </Button>
          {adjusting ? (
            <Card className="space-y-6">
              <PriceAdjustmentPanel
                tab={tab}
                selected={selected}
                onApplied={() => setAdjustmentsVersion((v) => v + 1)}
              />
              <PriceAdjustmentList version={adjustmentsVersion} />
            </Card>
          ) : null}
        </>
      ) : null}

      <div className="flex items-center gap-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.entity}
            type="button"
            role="tab"
            aria-selected={tab === t.entity}
            className={`rounded-lg border px-4 py-2 text-sm font-medium transition ${
              tab === t.entity
                ? 'border-accent bg-accent text-white'
                : 'border-surface-border bg-white text-ink hover:bg-surface'
            }`}
            onClick={() => setTab(t.entity)}
          >
            {t.label}
          </button>
        ))}
        {loading ? <span className="text-xs text-ink-muted">Cargando…</span> : null}
      </div>

      <Card>
        {tab === 'material' ? <CatalogBoardsTable {...tableProps('material')} /> : null}
        {tab === 'edgeBanding' ? <CatalogEdgesTable {...tableProps('edgeBanding')} /> : null}
        {tab === 'hardware' ? <CatalogHardwareTable {...tableProps('hardware')} /> : null}
        {tab === 'supplier' ? <CatalogSuppliersTable /> : null}
      </Card>

      {history ? (
        <PriceHistoryDialog
          entity={history.entity}
          entityId={history.id}
          name={history.name}
          onClose={closeHistory}
        />
      ) : null}
    </div>
  );
}
