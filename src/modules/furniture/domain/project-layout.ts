import { buildCutLayout, guillotineLayout } from '@core/cutLayout';
import type { CutLayoutSettings } from '@core/cutLayout';
import { projectStock } from '@core/stock';
import type { LiveStock, StockConsumption, StockedMaterial } from '@core/stock';
import type { EdgeBanding, Furniture, Hardware, Material, Offcut, Project } from '@prisma/client';
import { furnitureToCoreModule, toFurnitureCatalog } from './furniture-core.mapper';

/** Catalog rows in the order GET returns them (see catalog-order). */
export type StockRows = {
  materials: readonly Material[];
  edgeBandings: readonly EdgeBanding[];
  hardware: readonly Hardware[];
  offcuts: readonly Offcut[];
};

export type ProjectLayoutRows = StockRows & {
  project: Pick<Project, 'sawKerfM' | 'boardTrimM' | 'useStock' | 'stockConsumption'>;
  furniture: readonly Furniture[];
};

/** Current workshop stock: every catalog item is present, also with nothing in stock. */
export function liveStockFromRows(rows: StockRows): LiveStock {
  const materials: Record<string, StockedMaterial> = {};
  for (const m of rows.materials) {
    materials[m.id] = {
      sheets: m.stockSheets ?? 0,
      offcuts: rows.offcuts
        .filter((o) => o.materialId === m.id)
        .map(({ id, lengthM, widthM, qty, note, sourceProjectId }) => ({
          id,
          lengthM,
          widthM,
          qty,
          note,
          sourceProjectId,
        })),
    };
  }
  return {
    materials,
    edges: Object.fromEntries(rows.edgeBandings.map((e) => [e.id, e.stockMeters ?? 0])),
    hardware: Object.fromEntries(rows.hardware.map((h) => [h.id, h.stockQty ?? 0])),
  };
}

/**
 * Catalog, modules and cut layout of a project from its rows. `stock` is what the layout and the
 * purchase order use (see projectStock); `liveStock` is the current one.
 */
export function buildProjectLayout(rows: ProjectLayoutRows) {
  const { project } = rows;
  const catalog = toFurnitureCatalog(rows.materials, rows.edgeBandings, rows.hardware);
  const modules = rows.furniture.map((f) => furnitureToCoreModule(f, catalog));
  const liveStock = liveStockFromRows(rows);
  const stock = projectStock(
    project.useStock,
    (project.stockConsumption ?? null) as unknown as StockConsumption | null,
    liveStock,
  );
  const settings: CutLayoutSettings = {
    sawKerfM: project.sawKerfM,
    boardTrimM: project.boardTrimM,
  };
  const layout = buildCutLayout(modules, catalog, settings, guillotineLayout, stock.materials);
  return { modules, catalog, liveStock, stock, layout };
}
