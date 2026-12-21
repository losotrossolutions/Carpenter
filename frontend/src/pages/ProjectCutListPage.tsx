import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { cutListSummary } from '@core/cutListGroup';
import { CUT_LIST_COLUMNS, CUT_LIST_LEGEND, cutListRowCells, formatMm } from '@core/cutListCsv';
import { Button } from '@/components/Button';
import { edgeBandingsToCatalog, materialsToBoardCatalog } from '@/lib/boardCatalog';
import { formatArs } from '@/lib/formatMoney';
import { hardwareUnitLabel } from '@/lib/hardwareOptions';
import * as api from '@/services/api';
import type { CutListRow, EdgeBanding, Material, ProjectCutList } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

type PageData = {
  projectName: string;
  furnitureCount: number;
  materials: Material[];
  edgeBandings: EdgeBanding[];
  cutList: ProjectCutList;
  quoteTotal: string;
};

const numberFormat = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Fecha local como dd/mm/aaaa. */
function formatDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

/** Filas agrupadas por material, respetando el orden del despiece. */
function rowsByMaterial(rows: readonly CutListRow[]): { materialId: string; rows: CutListRow[] }[] {
  const groups: { materialId: string; rows: CutListRow[] }[] = [];
  for (const row of rows) {
    const group = groups.find((g) => g.materialId === row.materialId);
    if (group) group.rows.push(row);
    else groups.push({ materialId: row.materialId, rows: [row] });
  }
  return groups;
}

/** Despiece del proyecto listo para imprimir o guardar como PDF (A4). */
export function ProjectCutListPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const flushFurnitureSaves = useAppStore((s) => s.flushFurnitureSaves);
  const [data, setData] = useState<PageData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const today = useMemo(() => new Date(), []);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        // Lo pendiente del editor se guarda antes, para que la página coincida con lo que se ve.
        await flushFurnitureSaves();
        const [project, furniture, materials, edgeBandings, cutList, quote] = await Promise.all([
          api.getProject(projectId),
          api.listFurniture(projectId),
          api.listMaterials(),
          api.listEdgeBandings(),
          api.getProjectCutList(projectId),
          api.getQuote(projectId),
        ]);
        if (cancelled) return;
        setData({
          projectName: project.name,
          furnitureCount: furniture.length,
          materials,
          edgeBandings,
          cutList,
          quoteTotal: quote.totalPrice,
        });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudo cargar el despiece.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, flushFurnitureSaves]);

  const catalog = useMemo(
    () =>
      data
        ? {
            boards: materialsToBoardCatalog(data.materials),
            edges: edgeBandingsToCatalog(data.edgeBandings),
            // El despiece no usa herrajes del catálogo: viajan ya sumados en `cutList.hardware`.
            hardware: [],
          }
        : null,
    [data],
  );

  if (!projectId) {
    return <p className="p-8 text-center text-sm text-ink-muted">Proyecto no válido.</p>;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted">
        Cargando despiece…
      </div>
    );
  }

  if (error || !data || !catalog) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p role="alert" className="text-sm text-red-600">
          {error ?? 'No se pudo cargar el despiece.'}
        </p>
        <Link to={`/project/${projectId}`} className="mt-4 inline-block text-sm text-accent underline">
          Volver al editor
        </Link>
      </div>
    );
  }

  const { rows, summary } = data.cutList;
  const hardware = data.cutList.hardware ?? [];
  const groups = rowsByMaterial(rows);
  const boardName = (id: string) => catalog.boards.find((b) => b.id === id)?.name ?? '—';

  return (
    <div className="cutlist-page mx-auto max-w-[1100px] bg-white px-6 py-8 text-ink">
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
      </div>

      <header className="mb-3 border-b border-black pb-3">
        <h1 className="text-xl font-semibold">Despiece · {data.projectName}</h1>
        <p className="mt-1 text-sm">
          {formatDate(today)} · {data.furnitureCount}{' '}
          {data.furnitureCount === 1 ? 'mueble' : 'muebles'}
        </p>
      </header>
      <p className="mb-4 text-xs">{CUT_LIST_LEGEND}</p>

      {groups.length === 0 ? (
        <p className="text-sm">El proyecto no tiene muebles.</p>
      ) : null}

      {groups.map((group) => {
        const subtotal = cutListSummary(group.rows, catalog);
        const thicknesses = [...new Set(group.rows.map((r) => formatMm(r.thicknessM)))];
        return (
          <section key={group.materialId} className="mb-6">
            <h2 className="mb-1 text-sm font-semibold">
              {boardName(group.materialId)} — {thicknesses.join(' / ')} mm
            </h2>
            <table
              className="cutlist-table w-full border-collapse text-[9pt]"
              data-cutlist-table
              data-material-id={group.materialId}
            >
              <thead>
                <tr>
                  {CUT_LIST_COLUMNS.map((c) => (
                    <th key={c} className="border border-black bg-gray-100 px-1 py-0.5 text-left">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              {group.rows.length > 1 ? (
                <tbody>
                  {group.rows.slice(0, -1).map((row, i) => (
                    <tr key={i}>
                      {cutListRowCells(row, catalog).map((cell, j) => (
                        <td key={j} className="border border-black px-1 py-0.5 align-top">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ) : null}
              {/* La última fila y el subtotal van juntos para que no se separen al imprimir. */}
              <tbody className="cutlist-tail">
                {group.rows.slice(-1).map((row, i) => (
                  <tr key={i}>
                    {cutListRowCells(row, catalog).map((cell, j) => (
                      <td key={j} className="border border-black px-1 py-0.5 align-top">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td
                    colSpan={CUT_LIST_COLUMNS.length}
                    className="border border-black px-1 py-0.5 font-semibold"
                  >
                    Subtotal: {numberFormat.format(subtotal.totalAreaM2)} m² de corte ·{' '}
                    {numberFormat.format(subtotal.totalEdgeMeters)} m de canto
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        );
      })}

      {hardware.length > 0 ? (
        <section className="hardware-block mb-6" data-hardware-block>
          <h2 className="mb-1 text-sm font-semibold">Herrajes</h2>
          <table className="cutlist-table w-full border-collapse text-[9pt]" data-hardware-table>
            <thead>
              <tr>
                {['Herraje', 'Cantidad', 'Unidad'].map((c) => (
                  <th key={c} className="border border-black bg-gray-100 px-1 py-0.5 text-left">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hardware.map((h) => (
                <tr key={h.hardwareId}>
                  <td className="border border-black px-1 py-0.5 align-top">{h.name}</td>
                  <td className="border border-black px-1 py-0.5 align-top">{h.qty}</td>
                  <td className="border border-black px-1 py-0.5 align-top">
                    {hardwareUnitLabel(h.unit, h.qty)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <section className="summary-block mt-6 text-[10pt]" data-cutlist-summary>
        <h2 className="mb-2 text-sm font-semibold">Resumen</h2>
        <h3 className="text-xs font-semibold">Tablero (m² de corte)</h3>
        <ul className="mb-2">
          {summary.materials.map((m) => (
            <li key={m.materialId}>
              {m.materialName}: {numberFormat.format(m.areaM2)} m² ({m.pieces}{' '}
              {m.pieces === 1 ? 'pieza' : 'piezas'})
            </li>
          ))}
          <li className="font-semibold">Total: {numberFormat.format(summary.totalAreaM2)} m²</li>
        </ul>
        <h3 className="text-xs font-semibold">Tapacanto (metros, con sobrante)</h3>
        <ul className="mb-2">
          {summary.edges.length === 0 ? <li>Sin tapacantos</li> : null}
          {summary.edges.map((e) => (
            <li key={e.edgeBandingId}>
              {e.edgeBandingName}: {numberFormat.format(e.meters)} m
            </li>
          ))}
          {summary.edges.length > 0 ? (
            <li className="font-semibold">
              Total: {numberFormat.format(summary.totalEdgeMeters)} m
            </li>
          ) : null}
        </ul>
        <p className="font-semibold">
          Presupuesto guardado:{' '}
          <span data-saved-total>{formatArs(Number(data.quoteTotal))}</span>
        </p>
      </section>
    </div>
  );
}
