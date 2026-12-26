import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { buildPurchaseOrder } from '@core/purchaseOrder';
import { stockConsumptionPlan, stockPlanKey, stockUndoPlan } from '@core/stock';
import type { StockUndoPlan } from '@core/stock';
import { buildProjectLayout, ProjectLayoutRows } from '../../furniture/domain/project-layout';
import {
  ConsumeResult,
  StockConsumptionRepository,
  StockConsumptionWrite,
} from '../domain/stock-consumption.repository';
import { CreateStockConsumptionDto } from '../dto/create-stock-consumption.dto';

export type UndoStockConsumptionResult = Pick<StockUndoPlan, 'restored' | 'skipped'>;

/** What to write to consume the stock that the project's cut layout and purchase order use. */
function consumptionOf(
  rows: ProjectLayoutRows & { project: { id: string } },
  { remnants }: CreateStockConsumptionDto,
): StockConsumptionWrite {
  const { id } = rows.project;
  if (rows.project.stockConsumption != null) {
    throw new ConflictException(`Project with id ${id} has already consumed stock`);
  }
  if (!rows.project.useStock) {
    throw new BadRequestException(`Project with id ${id} does not use the stock`);
  }
  if (rows.furniture.length === 0) {
    throw new BadRequestException('Project has no furniture');
  }
  const { modules, catalog, layout, liveStock, stock } = buildProjectLayout(rows);
  const order = buildPurchaseOrder(modules, catalog, layout, [], stock);
  const plan = stockConsumptionPlan(layout, order, liveStock, remnants);
  if ('error' in plan) throw new ConflictException(plan.error);

  const createdOffcuts = plan.newOffcuts.map((o) => ({ ...o, offcutId: randomUUID() }));
  return {
    remaining: plan.remaining,
    createOffcuts: createdOffcuts.map(({ offcutId, ...offcut }) => ({
      ...offcut,
      id: offcutId,
      sourceProjectId: id,
    })),
    consumption: {
      consumedAt: new Date().toISOString(),
      stock: plan.stock,
      edges: plan.edges,
      hardware: plan.hardware,
      createdOffcuts,
      planKey: stockPlanKey(
        layout,
        order.flatMap((g) => g.lines),
      ),
    },
  };
}

@Injectable()
export class StockConsumptionService {
  constructor(private readonly repository: StockConsumptionRepository) {}

  async consume(projectId: string, dto: CreateStockConsumptionDto): Promise<ConsumeResult> {
    const result = await this.repository.consume(projectId, (rows) =>
      consumptionOf({ ...rows, project: { ...rows.project, id: projectId } }, dto),
    );
    if (!result) throw new NotFoundException(`Project with id ${projectId} not found`);
    return result;
  }

  async undo(projectId: string): Promise<UndoStockConsumptionResult> {
    const plan = await this.repository.undo(projectId, (consumption, current) => {
      if (!consumption) {
        throw new ConflictException(`Project with id ${projectId} has not consumed stock`);
      }
      return stockUndoPlan(consumption, current);
    });
    if (!plan) throw new NotFoundException(`Project with id ${projectId} not found`);
    return { restored: plan.restored, skipped: plan.skipped };
  }
}
