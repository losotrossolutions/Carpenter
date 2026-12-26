import type { Offcut } from '@prisma/client';
import type {
  CreatedOffcut,
  LiveStock,
  RemainingStock,
  StockConsumption,
  StockUndoPlan,
} from '@core/stock';
import type { ProjectLayoutRows } from '../../furniture/domain/project-layout';

/** What consuming the stock of a project has to write. */
export type StockConsumptionWrite = {
  /** New quantities of what the layout used. */
  remaining: RemainingStock;
  createOffcuts: (Omit<CreatedOffcut, 'offcutId'> & { id: string; sourceProjectId: string })[];
  /** Snapshot saved in the project. */
  consumption: StockConsumption;
};

export type ConsumeResult = { consumption: StockConsumption; createdOffcuts: Offcut[] };

/**
 * Both operations run in one transaction that locks the project: the rows are read, `decide` says
 * what to write (or throws, rolling back) and every write requires the value that was read, so a
 * concurrent change answers 409. They resolve to `null` if the project does not exist.
 */
export abstract class StockConsumptionRepository {
  abstract consume(
    projectId: string,
    decide: (rows: ProjectLayoutRows) => StockConsumptionWrite,
  ): Promise<ConsumeResult | null>;

  abstract undo(
    projectId: string,
    decide: (consumption: StockConsumption | null, current: LiveStock) => StockUndoPlan,
  ): Promise<StockUndoPlan | null>;
}
