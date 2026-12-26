import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '@/components/Card';
import { StockBoardsTable } from '@/components/StockBoardsTable';
import { StockEdgesTable } from '@/components/StockEdgesTable';
import { StockHardwareTable } from '@/components/StockHardwareTable';
import { useAppStore } from '@/store/useAppStore';

type Tab = 'material' | 'edgeBanding' | 'hardware';

const TABS: { id: Tab; label: string }[] = [
  { id: 'material', label: 'Tableros' },
  { id: 'edgeBanding', label: 'Tapacantos' },
  { id: 'hardware', label: 'Herrajes' },
];

export function StockPage() {
  const navigate = useNavigate();
  const loading = useAppStore((s) => s.loading.catalog || s.loading.offcuts);
  const error = useAppStore((s) => s.error);
  const clearError = useAppStore((s) => s.clearError);
  const loadCatalog = useAppStore((s) => s.loadCatalog);
  const [tab, setTab] = useState<Tab>('material');

  useEffect(() => {
    clearError();
    void loadCatalog();
  }, [clearError, loadCatalog]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Stock</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Placas enteras, retazos, metros de tapacanto y herrajes que hay en el taller.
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

      <div className="flex items-center gap-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`rounded-lg border px-4 py-2 text-sm font-medium transition ${
              tab === t.id
                ? 'border-accent bg-accent text-white'
                : 'border-surface-border bg-white text-ink hover:bg-surface'
            }`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
        {loading ? <span className="text-xs text-ink-muted">Cargando…</span> : null}
      </div>

      <Card>
        {tab === 'material' ? <StockBoardsTable /> : null}
        {tab === 'edgeBanding' ? <StockEdgesTable /> : null}
        {tab === 'hardware' ? <StockHardwareTable /> : null}
      </Card>
    </div>
  );
}
