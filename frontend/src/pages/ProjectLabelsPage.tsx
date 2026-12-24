import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LABEL_FORMATS, paginateLabels, type LabelFormatId } from '@core/labels';
import { Button } from '@/components/Button';
import { PieceLabelView } from '@/components/PieceLabelView';
import {
  filterLabels,
  labelFilterOptions,
  labelPositions,
  loadLabelSettings,
  saveLabelSettings,
  type LabelFilter,
  type LabelSettings,
} from '@/lib/labelSettings';
import * as api from '@/services/api';
import type { ProjectLabels } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

const SELECT_CLASS = 'rounded-lg border border-surface-border bg-white px-2 py-1.5 text-sm text-ink';

/** Etiquetas de las piezas del proyecto, listas para imprimir en hoja A4 o en rollo. */
export function ProjectLabelsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const flushFurnitureSaves = useAppStore((s) => s.flushFurnitureSaves);
  const flushCutSettingsSave = useAppStore((s) => s.flushCutSettingsSave);
  const [data, setData] = useState<ProjectLabels | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<LabelSettings>(loadLabelSettings);
  const [filter, setFilter] = useState<LabelFilter>({ materialId: '', moduleId: '' });

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        // Lo pendiente del editor se guarda antes, para que la página coincida con lo que se ve.
        await Promise.all([flushFurnitureSaves(), flushCutSettingsSave()]);
        const labels = await api.getProjectLabels(projectId);
        if (!cancelled) setData(labels);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'No se pudieron cargar las etiquetas.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, flushFurnitureSaves, flushCutSettingsSave]);

  const changeSettings = (patch: Partial<LabelSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveLabelSettings(next);
  };

  if (!projectId) {
    return <p className="p-8 text-center text-sm text-ink-muted">Proyecto no válido.</p>;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted">
        Cargando etiquetas…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p role="alert" className="text-sm text-red-600">
          {error ?? 'No se pudieron cargar las etiquetas.'}
        </p>
        <Link to={`/project/${projectId}`} className="mt-4 inline-block text-sm text-accent underline">
          Volver al editor
        </Link>
      </div>
    );
  }

  const { format, startPosition } = settings;
  const spec = LABEL_FORMATS[format];
  const options = labelFilterOptions(data.labels);
  const labels = filterLabels(data.labels, filter);
  const pages = paginateLabels(labels, format, startPosition);

  return (
    <div className="labels-page mx-auto max-w-[1100px] px-6 py-8 text-ink">
      <div className="print:hidden">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={pages.length === 0} onClick={() => window.print()}>
            Imprimir / Guardar PDF
          </Button>
          <Link
            to={`/project/${projectId}`}
            className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-surface"
          >
            Volver al editor
          </Link>
        </div>
        <h1 className="mb-3 text-xl font-semibold">Etiquetas · {data.projectName}</h1>
        <div className="mb-3 flex flex-wrap items-end gap-4" data-label-controls>
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
            Formato
            <select
              className={SELECT_CLASS}
              value={format}
              onChange={(e) => changeSettings({ format: e.target.value as LabelFormatId })}
            >
              {(Object.keys(LABEL_FORMATS) as LabelFormatId[]).map((id) => (
                <option key={id} value={id}>
                  {LABEL_FORMATS[id].name}
                </option>
              ))}
            </select>
          </label>
          {format === 'a4-3x8' ? (
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
              Posición inicial
              <select
                className={SELECT_CLASS}
                value={startPosition}
                onChange={(e) => changeSettings({ startPosition: Number(e.target.value) })}
              >
                {Array.from({ length: labelPositions(format) }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
            Material
            <select
              className={SELECT_CLASS}
              value={filter.materialId}
              onChange={(e) => setFilter((f) => ({ ...f, materialId: e.target.value }))}
            >
              <option value="">Todos</option>
              {options.materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
            Mueble
            <select
              className={SELECT_CLASS}
              value={filter.moduleId}
              onChange={(e) => setFilter((f) => ({ ...f, moduleId: e.target.value }))}
            >
              <option value="">Todos</option>
              {options.modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mb-1 text-sm" role="status" data-label-count>
          {labels.length} {labels.length === 1 ? 'etiqueta' : 'etiquetas'} · {pages.length}{' '}
          {pages.length === 1 ? 'hoja' : 'hojas'}
        </p>
        <p className="mb-4 text-xs text-ink-muted">
          Imprimí a escala 100 % y sin encabezados ni pies de página.
        </p>
        {data.labels.length === 0 ? (
          <p className="text-sm">El proyecto no tiene muebles.</p>
        ) : labels.length === 0 ? (
          <p className="text-sm">Ninguna pieza coincide con los filtros.</p>
        ) : null}
      </div>

      <div className="labels-sheets overflow-x-auto">
        {pages.map((cells, page) => (
          <div
            key={page}
            className={`labels-sheet labels-sheet-${format} mb-4 grid content-start overflow-hidden bg-white shadow`}
            style={{
              width: `${spec.pageWidthMm}mm`,
              height: `${spec.marginTopMm + spec.rows * spec.heightMm}mm`,
              paddingTop: `${spec.marginTopMm}mm`,
              paddingLeft: `${spec.marginLeftMm}mm`,
              boxSizing: 'border-box',
              gridTemplateColumns: `repeat(${spec.columns}, ${spec.widthMm}mm)`,
              gridAutoRows: `${spec.heightMm}mm`,
            }}
            data-label-sheet={page + 1}
          >
            {cells.map((label, i) => (
              <div key={label?.ref ?? `empty-${i}`} className="labels-cell">
                {label ? <PieceLabelView label={label} format={format} /> : null}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
