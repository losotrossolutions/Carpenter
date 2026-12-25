import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { buildClientQuotePreview, type BusinessDefaults } from '@core/clientQuote';
import { Button } from '@/components/Button';
import { ClientQuoteDocumentView } from '@/components/ClientQuoteDocumentView';
import { ClientQuoteForm } from '@/components/ClientQuoteForm';
import { IssuedQuoteList } from '@/components/IssuedQuoteList';
import { QuoteInternalPanel } from '@/components/QuoteInternalPanel';
import { QuoteLaborTable } from '@/components/QuoteLaborTable';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import { errMessage } from '@/lib/errMessage';
import * as api from '@/services/api';
import type { IssuedQuoteSummary } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

/** Presupuesto para el cliente: formulario a la izquierda y documento a la derecha. */
export function ProjectQuotePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const project = useAppStore((s) => s.project);
  const profile = useAppStore((s) => s.businessProfile);
  const modules = useAppStore((s) => s.furnitureModules);
  const overrides = useAppStore((s) => s.furnitureLaborOverrides);
  const catalog = useAppStore(selectFurnitureCatalog);
  const projectSave = useAppStore((s) => s.projectSave);
  const profileSave = useAppStore((s) => s.businessProfileSave);
  const furnitureSave = useAppStore((s) => s.furnitureSave);
  const loadWorkspace = useAppStore((s) => s.loadWorkspace);
  const loadProfile = useAppStore((s) => s.loadBusinessProfile);
  const flushQuoteSaves = useAppStore((s) => s.flushQuoteSaves);
  const retryQuoteSaves = useAppStore((s) => s.retryQuoteSaves);
  const updateProjectQuote = useAppStore((s) => s.updateProjectQuote);
  const setLaborOverride = useAppStore((s) => s.setFurnitureLaborOverride);
  const storeError = useAppStore((s) => s.error);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<IssuedQuoteSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [baseDate] = useState(() => new Date());

  const refreshIssued = useCallback(async () => {
    if (!projectId) return;
    setIssued(await api.listIssuedQuotes(projectId));
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setReady(false);
    setError(null);
    (async () => {
      try {
        // loadWorkspace envía antes lo pendiente del proyecto y de los muebles.
        await Promise.all([loadWorkspace(projectId), loadProfile()]);
        await flushQuoteSaves();
        await refreshIssued();
        if (!cancelled) setReady(true);
      } catch (e) {
        if (!cancelled) setError(errMessage(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, loadWorkspace, loadProfile, flushQuoteSaves, refreshIssued]);

  const defaults = useMemo<BusinessDefaults | null>(
    () =>
      profile
        ? {
            laborRatePerHour: Number(profile.laborRatePerHour),
            minutesPerPiece: profile.minutesPerPiece,
            minutesPerEdgeMeter: profile.minutesPerEdgeMeter,
            minutesPerHardware: profile.minutesPerHardware,
            marginPct: Number(profile.marginPct),
            vatRate: Number(profile.vatRate),
            validityDays: profile.validityDays,
            paymentTerms: profile.paymentTerms,
            deliveryTerms: profile.deliveryTerms,
            drawings: profile.quoteDrawings,
          }
        : null,
    [profile],
  );

  const preview = useMemo(() => {
    if (!project || !profile || !defaults || project.id !== projectId) return null;
    return buildClientQuotePreview({
      modules,
      catalog,
      business: {
        name: profile.name,
        taxId: profile.taxId,
        phone: profile.phone,
        email: profile.email,
        address: profile.address,
        logoDataUrl: profile.logoDataUrl,
      },
      defaults,
      settings: project.quoteSettings,
      client: {
        name: project.clientName ?? null,
        phone: project.clientPhone ?? null,
        email: project.clientEmail ?? null,
        address: project.clientAddress ?? null,
      },
      projectName: project.name,
      overrides,
      baseDate,
    });
  }, [project, profile, defaults, modules, catalog, overrides, baseDate, projectId]);

  const saving =
    projectSave.status === 'saving' ||
    profileSave.status === 'saving' ||
    furnitureSave.status === 'saving';
  const failed =
    projectSave.status === 'error' ||
    profileSave.status === 'error' ||
    furnitureSave.status === 'error';

  const issue = async () => {
    if (!projectId || busy) return;
    if (!window.confirm('¿Emitir el presupuesto? Quedará congelado con los datos actuales.')) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await flushQuoteSaves();
      if (useAppStore.getState().hasUnsavedQuoteSaves()) {
        throw new Error('No se pudieron guardar los cambios. Reintentá antes de emitir.');
      }
      const created = await api.issueClientQuote(projectId);
      navigate(`/presupuestos/${created.id}`);
    } catch (e) {
      setError(errMessage(e));
      setBusy(false);
    }
  };

  if (!projectId) {
    return <p className="p-8 text-center text-sm text-ink-muted">Proyecto no válido.</p>;
  }

  const shownError = error ?? storeError;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 print:max-w-none print:p-0">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <Link
            to={`/project/${projectId}`}
            className="text-xs font-medium uppercase tracking-wide text-accent hover:underline"
          >
            ← Volver al proyecto
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Presupuesto{project ? ` · ${project.name}` : ''}
          </h1>
        </div>
        <div className="flex items-center gap-3 text-sm" role="status" aria-live="polite">
          {saving ? (
            <span className="text-ink-muted">Guardando…</span>
          ) : failed ? (
            <>
              <span className="text-red-700">No se pudo guardar ·</span>
              <Button variant="ghost" onClick={() => void retryQuoteSaves()}>
                Reintentar
              </Button>
            </>
          ) : (
            <span className="text-ink-muted">Guardado</span>
          )}
          <Link to="/taller" className="text-accent hover:text-accent-hover">
            Taller
          </Link>
          <Button variant="ghost" onClick={() => window.print()}>
            Imprimir
          </Button>
          <Button onClick={() => void issue()} disabled={busy || !ready || saving || failed}>
            Emitir
          </Button>
        </div>
      </header>

      {shownError ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 print:hidden">
          {shownError}
        </p>
      ) : null}

      {!ready || !preview || !project || !defaults ? (
        <p className="text-sm text-ink-muted">{error ? '' : 'Cargando…'}</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] print:block">
          <div className="space-y-4 print:hidden">
            <ClientQuoteForm
              project={project}
              defaults={defaults}
              onClient={updateProjectQuote}
              onSettings={(quoteSettings) => updateProjectQuote({ quoteSettings })}
            />
            <QuoteLaborTable
              labor={preview.labor}
              rates={defaults}
              onChange={setLaborOverride}
            />
            <QuoteInternalPanel
              internal={preview.internal}
              laborRatePerHour={
                project.quoteSettings?.laborRatePerHour ?? defaults.laborRatePerHour
              }
            />
            <IssuedQuoteList quotes={issued} />
          </div>
          <div className="clientquote-page">
            <ClientQuoteDocumentView document={preview.document} />
          </div>
        </div>
      )}
    </div>
  );
}
