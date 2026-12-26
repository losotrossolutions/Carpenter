import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { CutLayoutSettings } from '@core/cutLayout';
import { Button } from '@/components/Button';
import { CutSheetSvg } from '@/components/CutSheetSvg';
import { ProjectStockToggle } from '@/components/ProjectStockToggle';
import { StockConsumptionPanel } from '@/components/StockConsumptionPanel';
import { TextField } from '@/components/TextField';
import { budgetPiecesCost, mmText, sizeMmText } from '@/lib/cutLayoutBudget';
import {
  cutSettingLimitsMm,
  formatSettingMm,
  parseCutSettingMm,
  sameSettingM,
  type CutSettingKey,
} from '@/lib/cutLayoutSettings';
import { downloadBlob } from '@/lib/fileDownload';
import { formatArs } from '@/lib/formatMoney';
import { sheetCountsText, sheetOriginText, sheetTrimM } from '@/lib/projectStock';
import * as api from '@/services/api';
import type {
  Material,
  Project,
  ProjectCutLayout,
  ProjectCutLayoutGroup,
  PurchaseOrderDocument,
} from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

type PageData = {
  project: Project;
  materials: Material[];
  layout: ProjectCutLayout;
  /** Pedido del mismo plan; solo con un descuento hecho o al pedirlo para descontar. */
  order: PurchaseOrderDocument | null;
};

const FIELDS: { key: CutSettingKey; label: string }[] = [
  { key: 'sawKerfM', label: 'Sierra (mm)' },
  { key: 'boardTrimM', label: 'Refilado (mm)' },
];

const m2Format = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const pctFormat = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Fecha local como dd/mm/aaaa. */
function formatDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

const REASON_TEXT = {
  'too-large': 'más grande que la placa',
  grain: 'no entra con la veta',
} as const;

function errorText(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

/** Plan de corte del proyecto: una placa por bloque y por hoja A4 apaisada al imprimir. */
export function ProjectCutLayoutPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const flushFurnitureSaves = useAppStore((s) => s.flushFurnitureSaves);
  const flushCutSettingsSave = useAppStore((s) => s.flushCutSettingsSave);
  const saveProjectCutSettings = useAppStore((s) => s.saveProjectCutSettings);
  const [data, setData] = useState<PageData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<'idle' | 'saving' | 'reloading'>('idle');
  const [drafts, setDrafts] = useState<Record<CutSettingKey, string>>({
    sawKerfM: '',
    boardTrimM: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<CutSettingKey, string>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const today = useMemo(() => new Date(), []);
  const requestSeq = useRef(0);

  const applyLayout = useCallback((layout: ProjectCutLayout) => {
    setDrafts({
      sawKerfM: formatSettingMm(layout.settings.sawKerfM),
      boardTrimM: formatSettingMm(layout.settings.boardTrimM),
    });
    setFieldErrors({});
  }, []);

  /**
   * Vuelve a pedir el proyecto y el plan (y el pedido, con `withOrder` o un descuento hecho);
   * descarta la respuesta, y devuelve null, si ya se pidió otra.
   */
  const reload = useCallback(async (withOrder = false): Promise<PageData | null> => {
    if (!projectId) return null;
    const seq = ++requestSeq.current;
    // Lo pendiente del editor se guarda antes, para que la página coincida con lo que se ve.
    await Promise.all([flushFurnitureSaves(), flushCutSettingsSave()]);
    // El flush no rechaza: un guardado fallido solo se ve en el estado de la cola.
    if (useAppStore.getState().furnitureSave.status === 'error') {
      throw new Error('No se pudieron guardar los cambios. Reintentá antes de ver el plan.');
    }
    const [project, materials, layout] = await Promise.all([
      api.getProject(projectId),
      api.listMaterials(),
      api.getProjectCutLayout(projectId),
    ]);
    const order =
      withOrder || project.stockConsumption
        ? await api.getProjectPurchaseOrder(projectId)
        : null;
    if (seq !== requestSeq.current) return null;
    const next = { project, materials, layout, order };
    setData(next);
    applyLayout(layout);
    return next;
  }, [projectId, flushFurnitureSaves, flushCutSettingsSave, applyLayout]);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        await reload();
      } catch (e) {
        if (!cancelled) setError(errorText(e, 'No se pudo cargar el plan de corte.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      // Lo que quede en vuelo es de otro proyecto.
      requestSeq.current += 1;
    };
  }, [projectId, reload]);

  /** Recalcula el plan sin sacar la página de la vista. */
  const refresh = async () => {
    setStatus('reloading');
    try {
      await reload();
    } finally {
      setStatus('idle');
    }
  };

  /** Plan y pedido al día, como los va a usar el servidor al descontar. */
  const loadStockPlan = async () => {
    const next = await reload(true);
    return next?.order ? { layout: next.layout, order: next.order } : null;
  };

  /** Guarda los ajustes en el proyecto y vuelve a pedir el plan. */
  const commit = async (key: CutSettingKey) => {
    if (!projectId || !data || status !== 'idle') return;
    const parsed = parseCutSettingMm(key, drafts[key]);
    if (!parsed.ok) {
      setFieldErrors((f) => ({ ...f, [key]: parsed.error }));
      return;
    }
    setFieldErrors((f) => ({ ...f, [key]: undefined }));
    const current = data.layout.settings;
    if (sameSettingM(parsed.valueM, current[key])) {
      setDrafts((d) => ({ ...d, [key]: formatSettingMm(current[key]) }));
      return;
    }
    const next: CutLayoutSettings = { ...current, [key]: parsed.valueM };
    setSaveError(null);
    setStatus('saving');
    try {
      await saveProjectCutSettings(projectId, next);
      setStatus('reloading');
      await reload();
    } catch (e) {
      setSaveError(errorText(e, 'No se pudo guardar el ajuste.'));
      setDrafts((d) => ({ ...d, [key]: formatSettingMm(current[key]) }));
    } finally {
      setStatus('idle');
    }
  };

  /** Descarga el ZIP de DXF, con lo pendiente del editor ya guardado. */
  const exportCnc = async () => {
    if (!projectId || exporting) return;
    setExportError(null);
    setExporting(true);
    try {
      await flushFurnitureSaves();
      // El flush no rechaza: un guardado fallido solo se ve en el estado de la cola.
      if (useAppStore.getState().furnitureSave.status === 'error') {
        throw new Error('No se pudieron guardar los cambios. Reintentá antes de exportar.');
      }
      const { blob, fileName } = await api.exportProjectCnc(projectId);
      downloadBlob(fileName, blob);
    } catch (e) {
      setExportError(errorText(e, 'No se pudo exportar para CNC.'));
    } finally {
      setExporting(false);
    }
  };

  if (!projectId) {
    return <p className="p-8 text-center text-sm text-ink-muted">Proyecto no válido.</p>;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted">
        Cargando plan de corte…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p role="alert" className="text-sm text-red-600">
          {error ?? 'No se pudo cargar el plan de corte.'}
        </p>
        <Link to={`/project/${projectId}`} className="mt-4 inline-block text-sm text-accent underline">
          Volver al editor
        </Link>
      </div>
    );
  }

  const { groups, settings } = data.layout;
  const unplacedGroups = groups.filter((g) => g.unplaced.length > 0);
  const useStock = data.project.useStock ?? false;
  const consumed = Boolean(data.project.stockConsumption);

  return (
    <div className="cutlayout-page mx-auto max-w-[1100px] bg-white px-6 py-8 text-ink">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="primary" onClick={() => window.print()}>
          Imprimir / Guardar PDF
        </Button>
        <Link
          to={`/project/${projectId}`}
          className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-surface"
        >
          Volver al editor
        </Link>
        <Link
          to={`/project/${projectId}/etiquetas`}
          className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-surface"
        >
          Etiquetas
        </Link>
        <Link
          to={`/project/${projectId}/pedido`}
          className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-surface"
        >
          Pedido
        </Link>
        <Button
          variant="ghost"
          disabled={exporting || status !== 'idle' || groups.length === 0}
          onClick={() => void exportCnc()}
        >
          Exportar CNC (DXF)
        </Button>
      </div>
      {exportError ? (
        <p role="alert" className="mb-4 text-sm text-red-600 print:hidden" data-cnc-export-error>
          {exportError}
        </p>
      ) : null}

      <header className="mb-3 border-b border-black pb-3">
        <h1 className="text-xl font-semibold">Plan de corte · {data.project.name}</h1>
        <p className="mt-1 text-sm">{formatDate(today)}</p>
        <div className="mt-3 flex flex-wrap items-start gap-4 print:hidden" data-cutlayout-settings>
          {FIELDS.map(({ key, label }) => {
            const limits = cutSettingLimitsMm(key);
            return (
              <div key={key} className="w-40">
                <TextField
                  label={label}
                  name={key}
                  inputMode="decimal"
                  value={drafts[key]}
                  hint={`De ${limits.min} a ${limits.max} mm`}
                  aria-invalid={fieldErrors[key] ? true : undefined}
                  disabled={status !== 'idle'}
                  onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                  onBlur={() => void commit(key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void commit(key);
                  }}
                />
                {fieldErrors[key] ? (
                  <p className="mt-1 text-xs text-red-600" data-setting-error={key}>
                    {fieldErrors[key]}
                  </p>
                ) : null}
              </div>
            );
          })}
          <p
            className="self-center text-sm text-ink-muted"
            role="status"
            aria-live="polite"
            data-cutlayout-status
          >
            {status === 'saving'
              ? 'Guardando…'
              : status === 'reloading'
                ? 'Recalculando el plan…'
                : ''}
          </p>
        </div>
        {saveError ? (
          <p role="alert" className="mt-2 text-sm text-red-600 print:hidden" data-setting-save-error>
            {saveError}
          </p>
        ) : null}
        <p className="mt-2 hidden text-sm print:block">
          Sierra: {formatSettingMm(settings.sawKerfM)} mm · Refilado:{' '}
          {formatSettingMm(settings.boardTrimM)} mm
        </p>
        <div className="mt-3 print:hidden">
          <ProjectStockToggle
            projectId={projectId}
            useStock={useStock}
            consumed={consumed}
            disabled={status !== 'idle'}
            onSaved={refresh}
          />
          {useStock && !consumed ? (
            <p className="mt-2 text-sm text-ink-muted" data-stock-shared-warning>
              El stock no se reserva hasta descontarlo: otro proyecto puede estar contando con las
              mismas placas
            </p>
          ) : null}
          {useStock ? (
            <StockConsumptionPanel
              key={projectId}
              projectId={projectId}
              consumption={data.project.stockConsumption ?? null}
              layout={data.layout}
              order={data.order}
              materials={data.materials}
              disabled={status !== 'idle'}
              onLoadPlan={loadStockPlan}
              onChanged={refresh}
            />
          ) : null}
        </div>
      </header>

      {unplacedGroups.length > 0 ? (
        <div
          role="alert"
          className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800 print:border-black print:bg-white print:text-black"
          data-cutlayout-unplaced
        >
          <p className="font-semibold">Hay piezas que no entran en la placa:</p>
          <ul className="mt-1 list-disc pl-5">
            {unplacedGroups.flatMap((g) =>
              g.unplaced.map((u) => {
                const info = g.pieces[u.ref];
                const name = info
                  ? `${info.moduleName} · ${info.label} (${sizeMmText(info.lengthM, info.widthM)} mm)`
                  : u.ref;
                return (
                  <li key={`${g.materialId}:${u.ref}`}>
                    {name} — {REASON_TEXT[u.reason]}
                  </li>
                );
              }),
            )}
          </ul>
        </div>
      ) : null}

      {groups.length === 0 ? (
        <p className="text-sm">El proyecto no tiene muebles.</p>
      ) : (
        <SummaryTable groups={groups} materials={data.materials} useStock={useStock} />
      )}

      {groups.flatMap((group) =>
        group.sheets.map((sheet) => (
          <SheetBlock
            key={`${group.materialId}:${sheet.index}`}
            group={group}
            sheetIndex={sheet.index}
            trimM={settings.boardTrimM}
            useStock={useStock}
          />
        )),
      )}
    </div>
  );
}

type SummaryProps = {
  groups: ProjectCutLayoutGroup[];
  materials: Material[];
  useStock: boolean;
};

function SummaryTable({ groups, materials, useStock }: SummaryProps) {
  const th = 'border border-black bg-gray-100 px-1 py-0.5 text-left';
  const td = 'border border-black px-1 py-0.5 align-top';
  return (
    <section className="summary-block mb-6 text-[10pt]">
      <h2 className="mb-1 text-sm font-semibold">Resumen por material</h2>
      <table className="w-full border-collapse text-[9pt]" data-cutlayout-summary>
        <thead>
          <tr>
            <th className={th}>Material</th>
            <th className={th}>Placas</th>
            <th className={th}>Medida de placa</th>
            <th className={th}>m² de piezas</th>
            <th className={th}>Aprovechamiento</th>
            <th className={th}>
              {useStock ? 'Costo de placas nuevas' : 'Costo de placas enteras'}
            </th>
            <th className={th}>Costo por m² de pieza (presupuesto)</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => {
            const budget = budgetPiecesCost(g, materials);
            return (
              <tr key={g.materialId} data-material-id={g.materialId}>
                <td className={td}>{g.materialName}</td>
                <td className={td}>
                  {useStock ? sheetCountsText(g) || '0' : g.sheets.length}
                </td>
                <td className={td}>
                  {mmText(g.sheet.lengthM)} × {mmText(g.sheet.widthM)} mm
                </td>
                <td className={td}>{m2Format.format(g.piecesAreaM2)}</td>
                <td className={td}>{pctFormat.format(g.yieldPct)} %</td>
                <td className={td}>{formatArs(Number(g.sheetsCost))}</td>
                <td className={td}>{budget === null ? '—' : formatArs(budget)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

type SheetBlockProps = {
  group: ProjectCutLayoutGroup;
  sheetIndex: number;
  /** Refilado (m) del proyecto. */
  trimM: number;
  useStock: boolean;
};

function SheetBlock({ group, sheetIndex, trimM, useStock }: SheetBlockProps) {
  const sheet = group.sheets.find((s) => s.index === sheetIndex);
  if (!sheet) return null;
  const rows = [...sheet.placements]
    .map((p) => ({ placement: p, number: group.pieceNumbers[p.ref] ?? 0, info: group.pieces[p.ref] }))
    .sort((a, b) => a.number - b.number);
  const pieceSizes: Record<string, { lengthM: number; widthM: number }> = {};
  for (const [ref, info] of Object.entries(group.pieces)) {
    pieceSizes[ref] = { lengthM: info.lengthM, widthM: info.widthM };
  }
  const th = 'border border-black bg-gray-100 px-1 py-0.5 text-left';
  const td = 'border border-black px-1 py-0.5 align-top';
  return (
    <section
      className="cutlayout-sheet mb-8"
      data-cutlayout-sheet
      data-material-id={group.materialId}
      data-sheet-index={sheet.index}
    >
      <h2 className="mb-2 text-sm font-semibold">
        {group.materialName} — placa {sheet.index} de {group.sheets.length}
        {useStock ? <span data-sheet-origin> · {sheetOriginText(sheet)}</span> : null}
      </h2>
      <CutSheetSvg
        sheet={sheet}
        trimM={sheetTrimM(sheet, trimM)}
        pieceNumbers={group.pieceNumbers}
        pieceSizes={pieceSizes}
        hasGrain={group.hasGrain}
        patternId={`remnant-${group.materialId}-${sheet.index}`}
      />
      <table className="mt-2 w-full border-collapse text-[9pt]" data-cutlayout-pieces>
        <thead>
          <tr>
            <th className={th}>Nº</th>
            <th className={th}>Mueble</th>
            <th className={th}>Pieza</th>
            <th className={th}>Largo × Ancho de corte (mm)</th>
            <th className={th}>Girada</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ placement, number, info }) => (
            <tr key={placement.ref} data-piece-row={number}>
              <td className={td}>{number}</td>
              <td className={td}>{info?.moduleName ?? '—'}</td>
              <td className={td}>{info?.label ?? placement.ref}</td>
              <td className={td}>{info ? sizeMmText(info.lengthM, info.widthM) : '—'}</td>
              <td className={td}>{placement.rotated ? 'Sí' : 'No'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
