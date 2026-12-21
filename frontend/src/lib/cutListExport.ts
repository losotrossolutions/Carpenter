import { buildCutList } from '@core/cutList';
import { cutListToCsv } from '@core/cutListCsv';
import { groupCutList, type CutListRow } from '@core/cutListGroup';
import type { FurnitureCatalog, FurnitureModule } from '@core/types';

/** Fecha local como aaaa-mm-dd. */
export function localIsoDate(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

/** Nombre del archivo: `despiece-<proyecto>-<aaaa-mm-dd>.csv` con el proyecto como slug. */
export function cutListFileName(projectName: string, date: Date): string {
  const slug = projectName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `despiece-${slug || 'proyecto'}-${localIsoDate(date)}.csv`;
}

/** Despiece agrupado de todos los muebles del proyecto, el mismo que usa el CSV. */
export function projectCutListRows(
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
): CutListRow[] {
  return groupCutList(
    modules.flatMap((m) => buildCutList(m, catalog)),
    catalog,
  );
}

/** Descarga un texto como archivo CSV (UTF-8) desde el navegador. */
export function downloadCsv(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Se revoca con demora: en algunos navegadores la descarga falla si la URL se libera al instante.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Genera y descarga el CSV del despiece del proyecto. */
export function exportProjectCutListCsv(
  projectName: string,
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
  date: Date = new Date(),
): void {
  const csv = cutListToCsv(projectCutListRows(modules, catalog), catalog);
  downloadCsv(cutListFileName(projectName, date), csv);
}
