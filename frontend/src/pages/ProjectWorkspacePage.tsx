import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/Button';
import { FurnitureEditor } from '@/components/FurnitureEditor';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import { exportProjectCutListCsv } from '@/lib/cutListExport';
import { useAppStore } from '@/store/useAppStore';

export function ProjectWorkspacePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const project = useAppStore((s) => s.project);
  const furnitureModules = useAppStore((s) => s.furnitureModules);
  const sceneSelectedModuleId = useAppStore((s) => s.sceneSelectedModuleId);
  const setSceneSelectedModuleId = useAppStore((s) => s.setSceneSelectedModuleId);
  const loadState = useAppStore((s) => s.loadState);
  const loading = useAppStore((s) => s.loading);
  const error = useAppStore((s) => s.error);
  const loadWorkspace = useAppStore((s) => s.loadWorkspace);
  const clearError = useAppStore((s) => s.clearError);

  useEffect(() => {
    if (!projectId) return;
    void loadWorkspace(projectId);
  }, [projectId, loadWorkspace]);

  const furnitureSave = useAppStore((s) => s.furnitureSave);
  const flushFurnitureSaves = useAppStore((s) => s.flushFurnitureSaves);
  const retryFurnitureSave = useAppStore((s) => s.retryFurnitureSave);
  const discardFurnitureSaves = useAppStore((s) => s.discardFurnitureSaves);
  const blockedProjectId = useAppStore((s) => s.blockedProjectId);

  /** El store puede conservar el proyecto anterior: no se muestra su editor con otra URL. */
  const isCurrent = project?.id === projectId;

  const handleRetryBlocked = async () => {
    if (!projectId) return;
    await retryFurnitureSave();
    if (useAppStore.getState().furnitureSave.status === 'idle') {
      await loadWorkspace(projectId);
    }
  };

  const handleDiscardBlocked = async () => {
    if (!projectId) return;
    discardFurnitureSaves();
    await loadWorkspace(projectId);
  };

  const catalog = useAppStore(selectFurnitureCatalog);

  const handleExportCsv = () => {
    exportProjectCutListCsv(project?.name ?? '', furnitureModules, catalog);
  };

  // Al salir del proyecto se envía lo pendiente.
  useEffect(() => {
    return () => {
      void flushFurnitureSaves();
    };
  }, [flushFurnitureSaves]);

  // Al cerrar la pestaña: se fuerza el envío y se avisa si hay guardados en curso o con error.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      void flushFurnitureSaves();
      if (useAppStore.getState().furnitureSave.status !== 'idle') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [flushFurnitureSaves]);

  useEffect(() => {
    if (
      sceneSelectedModuleId &&
      !furnitureModules.some((m) => m.id === sceneSelectedModuleId)
    ) {
      setSceneSelectedModuleId(null);
    }
  }, [furnitureModules, sceneSelectedModuleId, setSceneSelectedModuleId]);

  if (!projectId) {
    return (
      <div className="p-8 text-center text-sm text-ink-muted">
        Proyecto no válido.{' '}
        <Link to="/" className="text-accent underline">
          Inicio
        </Link>
      </div>
    );
  }

  if (project && !isCurrent && blockedProjectId === projectId) {
    const saving = furnitureSave.status === 'saving';
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p role="alert" className="text-sm text-ink">
          {`Hay cambios sin guardar en «${project.name}»`}
        </p>
        {furnitureSave.error ? (
          <p className="mt-2 text-xs text-red-600">{furnitureSave.error}</p>
        ) : null}
        <div className="mt-4 flex flex-col gap-2">
          <Button variant="primary" disabled={saving} onClick={() => void handleRetryBlocked()}>
            Reintentar guardado
          </Button>
          <Button variant="ghost" disabled={saving} onClick={() => void handleDiscardBlocked()}>
            Descartar cambios y continuar
          </Button>
        </div>
      </div>
    );
  }

  if (loadState === 'error' && !isCurrent) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p className="text-sm text-red-600">{error}</p>
        <Link to="/" className="mt-4 inline-block text-sm text-accent underline">
          Volver al inicio
        </Link>
      </div>
    );
  }

  if (!isCurrent || loading.workspace) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted">
        Cargando proyecto…
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen min-w-0 max-w-[1680px] bg-[#f3f3f3] px-4 py-8">
      <header className="mb-6 border-b border-surface-border pb-5">
        <Link
          to="/"
          className="text-xs font-medium uppercase tracking-wide text-accent hover:underline"
        >
          ← Proyectos
        </Link>
        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              {project?.name ?? 'Proyecto'}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Diseño paramétrico de mobiliario · Espacio de edición técnica
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Button
              variant="ghost"
              disabled={furnitureModules.length === 0}
              onClick={handleExportCsv}
            >
              Exportar CSV
            </Button>
            <Link
              to={`/project/${projectId}/despiece`}
              className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
            >
              Despiece
            </Link>
            <Link
              to={`/project/${projectId}/corte`}
              className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
            >
              Plan de corte
            </Link>
            <Link
              to={`/project/${projectId}/etiquetas`}
              className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
            >
              Etiquetas
            </Link>
            <Link
              to={`/project/${projectId}/pedido`}
              className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
            >
              Pedido
            </Link>
            <Link
              to={`/project/${projectId}/presupuesto`}
              className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
            >
              Presupuesto
            </Link>
            <Link
              to="/taller"
              className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
            >
              Taller
            </Link>
            <Link
              to="/catalogo"
              className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
            >
              Catálogo
            </Link>
            <Link
              to="/stock"
              className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
            >
              Stock
            </Link>
          </div>
          <div className="flex items-center gap-2 text-sm" role="status" aria-live="polite">
            {furnitureSave.status === 'saving' ? (
              <span className="text-ink-muted">Guardando…</span>
            ) : furnitureSave.status === 'error' ? (
              <>
                <span className="text-red-700" title={furnitureSave.error}>
                  No se pudo guardar ·
                </span>
                <Button variant="ghost" onClick={() => void retryFurnitureSave()}>
                  Reintentar
                </Button>
              </>
            ) : (
              <span className="text-ink-muted">Guardado</span>
            )}
          </div>
        </div>
      </header>

      {error ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}{' '}
          <button type="button" className="underline" onClick={clearError}>
            Cerrar
          </button>
        </p>
      ) : null}

      <FurnitureEditor />
    </div>
  );
}
