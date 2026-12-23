import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma, PriceAdjustment, PriceChange } from '@prisma/client';
import type { CatalogEntity, CatalogTargets } from '@core/catalogLimits';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  ApplyAdjustmentData,
  CatalogRepository,
  PriceAdjustmentWithCount,
  UndoResult,
} from '../domain/catalog.repository';
import type { AdjustmentChange, AdjustmentItem } from '../domain/price-adjustment';
import { planUndo, RecordedChange } from '../domain/undo-plan';

/** Where clause of the items in scope; `null` when the catalog is left out. */
function scope(target: 'all' | string[] | undefined) {
  if (target === undefined) return null;
  return { where: target === 'all' ? undefined : { id: { in: target } } };
}

/** Writes the new price only if the item still has the one the change was computed from. */
function updatePrice(
  tx: Prisma.TransactionClient,
  { entity, entityId: id, oldPrice, newPrice }: AdjustmentChange,
): Promise<Prisma.BatchPayload> {
  switch (entity) {
    case 'material':
      return tx.material.updateMany({ where: { id, price: oldPrice }, data: { price: newPrice } });
    case 'edgeBanding':
      return tx.edgeBanding.updateMany({
        where: { id, pricePerMeter: oldPrice },
        data: { pricePerMeter: newPrice },
      });
    case 'hardware':
      return tx.hardware.updateMany({ where: { id, price: oldPrice }, data: { price: newPrice } });
  }
}

/** Current name and price of the items in scope, read with the given client. */
async function loadItems(
  client: Prisma.TransactionClient,
  targets: CatalogTargets,
): Promise<AdjustmentItem[]> {
  const items: AdjustmentItem[] = [];

  const materials = scope(targets.materials);
  if (materials) {
    const rows = await client.material.findMany({ ...materials, orderBy: { name: 'asc' } });
    for (const { id, name, price } of rows) {
      items.push({ entity: 'material', entityId: id, name, price });
    }
  }

  const edgeBandings = scope(targets.edgeBandings);
  if (edgeBandings) {
    const rows = await client.edgeBanding.findMany({ ...edgeBandings, orderBy: { name: 'asc' } });
    for (const { id, name, pricePerMeter } of rows) {
      items.push({ entity: 'edgeBanding', entityId: id, name, price: pricePerMeter });
    }
  }

  const hardware = scope(targets.hardware);
  if (hardware) {
    const rows = await client.hardware.findMany({
      ...hardware,
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    });
    for (const { id, name, price } of rows) {
      items.push({ entity: 'hardware', entityId: id, name, price });
    }
  }

  return items;
}

/** The items touched by some stored changes, as an adjustment scope. */
function targetsOf(changes: RecordedChange[]): CatalogTargets {
  const ids = (entity: CatalogEntity) => {
    const found = changes.filter((c) => c.entity === entity).map((c) => c.entityId);
    return found.length > 0 ? found : undefined;
  };
  return {
    materials: ids('material'),
    edgeBandings: ids('edgeBanding'),
    hardware: ids('hardware'),
  };
}

/** Throws (rolling the transaction back) if any price is no longer the expected one. */
async function updatePrices(
  tx: Prisma.TransactionClient,
  changes: AdjustmentChange[],
): Promise<void> {
  for (const change of changes) {
    const { count } = await updatePrice(tx, change);
    if (count !== 1) {
      throw new ConflictException(
        `The price of ${change.entity} ${change.entityId} changed, try again`,
      );
    }
  }
}

// One update per item: a large catalog needs more than the default 5 s.
const TRANSACTION_OPTIONS = { timeout: 30_000 };

@Injectable()
export class PrismaCatalogRepository extends CatalogRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  findItems(targets: CatalogTargets): Promise<AdjustmentItem[]> {
    return loadItems(this.prisma, targets);
  }

  applyAdjustment({
    percent,
    roundTo,
    targets,
    changes,
  }: ApplyAdjustmentData): Promise<PriceAdjustment> {
    return this.prisma.$transaction(
      async (tx) => {
        await updatePrices(tx, changes);
        const adjustment = await tx.priceAdjustment.create({
          data: { percent, roundTo, targets },
        });
        await tx.priceChange.createMany({
          data: changes.map(({ entity, entityId, oldPrice, newPrice }) => ({
            entity,
            entityId,
            oldPrice,
            newPrice,
            adjustmentId: adjustment.id,
          })),
        });
        return adjustment;
      },
      TRANSACTION_OPTIONS,
    );
  }

  undoAdjustment(id: string): Promise<UndoResult | null> {
    return this.prisma.$transaction(async (tx) => {
      // Claims the adjustment first: a concurrent undo waits here and then matches nothing.
      const { count } = await tx.priceAdjustment.updateMany({
        where: { id, undoneAt: null },
        data: { undoneAt: new Date() },
      });
      if (count === 0) return null;

      const rows = await tx.priceChange.findMany({ where: { adjustmentId: id, isUndo: false } });
      const changes = rows as RecordedChange[];
      const { restore, skipped } = planUndo(changes, await loadItems(tx, targetsOf(changes)));

      await updatePrices(tx, restore);
      await tx.priceChange.createMany({
        data: restore.map(({ entity, entityId, oldPrice, newPrice }) => ({
          entity,
          entityId,
          oldPrice,
          newPrice,
          adjustmentId: id,
          isUndo: true,
        })),
      });
      return { restored: restore, skipped };
    }, TRANSACTION_OPTIONS);
  }

  findAdjustments(limit: number): Promise<PriceAdjustmentWithCount[]> {
    return this.prisma.priceAdjustment.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { _count: { select: { changes: { where: { isUndo: false } } } } },
    });
  }

  findAdjustmentById(id: string): Promise<PriceAdjustment | null> {
    return this.prisma.priceAdjustment.findUnique({ where: { id } });
  }

  findPriceChanges(entity: CatalogEntity, entityId: string, limit: number): Promise<PriceChange[]> {
    return this.prisma.priceChange.findMany({
      where: { entity, entityId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  // Raw SQL: Prisma's `distinct` reads the whole history and filters it in memory.
  findLatestPriceChanges(): Promise<PriceChange[]> {
    return this.prisma.$queryRaw<PriceChange[]>(
      Prisma.sql`SELECT DISTINCT ON ("entity", "entityId") *
        FROM "PriceChange"
        ORDER BY "entity", "entityId", "createdAt" DESC, "id" DESC`,
    );
  }
}
