import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FurnitureEditor } from '@/components/FurnitureEditor';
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

  if ((loadState === 'loading' && !project) || loading.workspace) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted">
        Cargando proyecto…
      </div>
    );
  }

  if (loadState === 'error' && !project) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p className="text-sm text-red-600">{error}</p>
        <Link to="/" className="mt-4 inline-block text-sm text-accent underline">
          Volver al inicio
        </Link>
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
