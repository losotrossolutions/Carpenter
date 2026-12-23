import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PriceAdjustment, PriceChange } from '@prisma/client';
import { CATALOG_LIMITS, CatalogEntity, CatalogTargets } from '@core/catalogLimits';
import { CatalogRepository } from '../domain/catalog.repository';
import {
  AdjustmentChange,
  AdjustmentItem,
  computeAdjustmentChanges,
} from '../domain/price-adjustment';
import { CreatePriceAdjustmentDto } from '../dto/create-price-adjustment.dto';
import { PriceChangesQueryDto } from '../dto/price-changes-query.dto';

const HISTORY_LIMIT = 50;

const TARGET_ENTITIES: [keyof CatalogTargets, CatalogEntity][] = [
  ['materials', 'material'],
  ['edgeBandings', 'edgeBanding'],
  ['hardware', 'hardware'],
];

function toAdjustmentView({ id, createdAt, percent, roundTo, targets, undoneAt }: PriceAdjustment) {
  return {
    id,
    createdAt,
    percent: percent.toString(),
    roundTo: roundTo.toFixed(2),
    targets,
    undoneAt,
  };
}

function toChangeView({ entity, entityId, name, oldPrice, newPrice }: AdjustmentChange) {
  return { entity, entityId, name, oldPrice: oldPrice.toFixed(2), newPrice: newPrice.toFixed(2) };
}

function toPriceChangeView(change: PriceChange) {
  return {
    ...change,
    oldPrice: change.oldPrice.toFixed(2),
    newPrice: change.newPrice.toFixed(2),
  };
}

@Injectable()
export class CatalogService {
  constructor(private readonly catalogRepository: CatalogRepository) {}

  async createAdjustment({ percent, roundTo, targets, dryRun }: CreatePriceAdjustmentDto) {
    this.ensureSomeTarget(targets);
    const items = await this.catalogRepository.findItems(targets);
    this.ensureItemsExist(targets, items);

    const changes = computeAdjustmentChanges(items, percent, roundTo);
    this.ensurePricesWithinLimit(changes);
    if (dryRun) return { changes: changes.map(toChangeView) };

    const adjustment = await this.catalogRepository.applyAdjustment({
      percent,
      roundTo,
      targets,
      changes,
    });
    return { adjustment: toAdjustmentView(adjustment), changes: changes.map(toChangeView) };
  }

  async findAdjustments() {
    const adjustments = await this.catalogRepository.findAdjustments(HISTORY_LIMIT);
    return adjustments.map((adjustment) => ({
      ...toAdjustmentView(adjustment),
      changeCount: adjustment._count.changes,
    }));
  }

  async undoAdjustment(id: string) {
    const adjustment = await this.catalogRepository.findAdjustmentById(id);
    if (!adjustment) {
      throw new NotFoundException(`PriceAdjustment with id ${id} not found`);
    }
    // The repository checks it inside its transaction and returns null.
    const result = await this.catalogRepository.undoAdjustment(id);
    if (!result) {
      throw new ConflictException(`PriceAdjustment with id ${id} was already undone`);
    }
    return { restored: result.restored.map(toChangeView), skipped: result.skipped };
  }

  async findPriceChanges({ entity, entityId }: PriceChangesQueryDto) {
    const changes = await this.catalogRepository.findPriceChanges(entity, entityId, HISTORY_LIMIT);
    return changes.map(toPriceChangeView);
  }

  async findLatestPriceChanges() {
    const changes = await this.catalogRepository.findLatestPriceChanges();
    return changes.map(toPriceChangeView);
  }

  private ensurePricesWithinLimit(changes: AdjustmentChange[]): void {
    const { max } = CATALOG_LIMITS.price;
    const over = changes.filter((change) => change.newPrice.greaterThan(max));
    if (over.length > 0) {
      const names = over.map((change) => change.name).join(', ');
      throw new BadRequestException(`The new price would exceed ${max}: ${names}`);
    }
  }

  private ensureSomeTarget(targets: CatalogTargets): void {
    const some = TARGET_ENTITIES.some(([key]) => {
      const target = targets[key];
      return target === 'all' || (target?.length ?? 0) > 0;
    });
    if (!some) {
      throw new BadRequestException('targets must include at least one non-empty scope');
    }
  }

  private ensureItemsExist(targets: CatalogTargets, items: AdjustmentItem[]): void {
    for (const [key, entity] of TARGET_ENTITIES) {
      const target = targets[key];
      if (target === undefined || target === 'all') continue;
      const found = new Set(
        items.filter((item) => item.entity === entity).map((item) => item.entityId),
      );
      const missing = target.filter((id) => !found.has(id));
      if (missing.length > 0) {
        throw new BadRequestException(`Unknown ${entity} ids: ${missing.join(', ')}`);
      }
    }
  }
}
