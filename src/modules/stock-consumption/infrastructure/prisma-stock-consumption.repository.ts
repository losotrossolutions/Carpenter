import { ConflictException, Injectable } from '@nestjs/common';
import { Offcut, Prisma } from '@prisma/client';
import { liveStockFromRows } from '@core/stock';
import type { LiveStock, StockConsumption, StockUndoPlan } from '@core/stock';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  EDGE_BANDING_ORDER,
  HARDWARE_ORDER,
  MATERIAL_ORDER,
} from '../../furniture/domain/catalog-order';
import type { ProjectLayoutRows } from '../../furniture/domain/project-layout';
import {
  ConsumeResult,
  StockConsumptionRepository,
  StockConsumptionWrite,
} from '../domain/stock-consumption.repository';

const TRANSACTION_OPTIONS = { timeout: 30_000 };

/** Throws (rolling the transaction back) if the row no longer has the value that was read. */
function expectOne({ count }: Prisma.BatchPayload): void {
  if (count !== 1) throw new ConflictException('The stock changed, try again');
}

/** Locks the project row until the transaction ends and reads it. */
async function lockProject(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Project" WHERE "id" = ${id} FOR UPDATE`);
  return tx.project.findUnique({ where: { id } });
}

/** The catalog, in the order GET returns it, and the offcuts. */
async function readStockRows(tx: Prisma.TransactionClient) {
  const materials = await tx.material.findMany({ orderBy: MATERIAL_ORDER });
  const edgeBandings = await tx.edgeBanding.findMany({ orderBy: EDGE_BANDING_ORDER });
  const hardware = await tx.hardware.findMany({ orderBy: HARDWARE_ORDER });
  const offcuts = await tx.offcut.findMany();
  return { materials, edgeBandings, hardware, offcuts };
}

/** Writes the quantities left after consuming; offcuts left with none are deleted. */
async function writeRemaining(
  tx: Prisma.TransactionClient,
  current: LiveStock,
  { materials, edges, hardware }: StockConsumptionWrite['remaining'],
): Promise<void> {
  for (const [id, { sheets, offcuts }] of Object.entries(materials)) {
    const read = current.materials[id];
    expectOne(
      await tx.material.updateMany({
        where: { id, stockSheets: read.sheets },
        data: { stockSheets: sheets },
      }),
    );
    for (const offcut of offcuts) {
      const where = { id: offcut.id, qty: read.offcuts.find((o) => o.id === offcut.id)!.qty };
      expectOne(
        offcut.qty === 0
          ? await tx.offcut.deleteMany({ where })
          : await tx.offcut.updateMany({ where, data: { qty: offcut.qty } }),
      );
    }
  }
  for (const [id, stockMeters] of Object.entries(edges)) {
    const where = { id, stockMeters: current.edges[id] };
    expectOne(await tx.edgeBanding.updateMany({ where, data: { stockMeters } }));
  }
  for (const [id, stockQty] of Object.entries(hardware)) {
    const where = { id, stockQty: current.hardware[id] };
    expectOne(await tx.hardware.updateMany({ where, data: { stockQty } }));
  }
}

/** Writes what undoing a consumption gives back. */
async function writeUndo(
  tx: Prisma.TransactionClient,
  current: LiveStock,
  plan: StockUndoPlan,
): Promise<void> {
  const currentQty = (offcutId: string) =>
    Object.values(current.materials)
      .flatMap((m) => m.offcuts)
      .find((o) => o.id === offcutId)!.qty;

  for (const [id, stockSheets] of Object.entries(plan.sheets)) {
    const where = { id, stockSheets: current.materials[id].sheets };
    expectOne(await tx.material.updateMany({ where, data: { stockSheets } }));
  }
  for (const [id, stockMeters] of Object.entries(plan.edges)) {
    const where = { id, stockMeters: current.edges[id] };
    expectOne(await tx.edgeBanding.updateMany({ where, data: { stockMeters } }));
  }
  for (const [id, stockQty] of Object.entries(plan.hardware)) {
    const where = { id, stockQty: current.hardware[id] };
    expectOne(await tx.hardware.updateMany({ where, data: { stockQty } }));
  }
  for (const { id, qty } of plan.updateOffcuts) {
    const where = { id, qty: currentQty(id) };
    expectOne(await tx.offcut.updateMany({ where, data: { qty } }));
  }
  for (const offcut of plan.createOffcuts) {
    await tx.offcut.create({ data: offcut });
  }
  for (const id of plan.deleteOffcuts) {
    expectOne(await tx.offcut.deleteMany({ where: { id, qty: currentQty(id) } }));
  }
}

@Injectable()
export class PrismaStockConsumptionRepository extends StockConsumptionRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  consume(
    projectId: string,
    decide: (rows: ProjectLayoutRows) => StockConsumptionWrite,
  ): Promise<ConsumeResult | null> {
    return this.prisma.$transaction(async (tx) => {
      const project = await lockProject(tx, projectId);
      if (!project) return null;
      const furniture = await tx.furniture.findMany({
        where: { projectId },
        orderBy: { createdAt: 'asc' },
      });
      const rows = { project, furniture, ...(await readStockRows(tx)) };
      const { remaining, createOffcuts, consumption } = decide(rows);

      await writeRemaining(tx, liveStockFromRows(rows), remaining);
      const createdOffcuts: Offcut[] = [];
      for (const data of createOffcuts) {
        const { id, materialId, lengthM, widthM, qty, sourceProjectId } = data;
        createdOffcuts.push(
          await tx.offcut.create({
            data: { id, materialId, lengthM, widthM, qty, sourceProjectId },
          }),
        );
      }
      await tx.project.update({
        where: { id: projectId },
        data: { stockConsumption: consumption as unknown as Prisma.InputJsonValue },
      });
      return { consumption, createdOffcuts };
    }, TRANSACTION_OPTIONS);
  }

  undo(
    projectId: string,
    decide: (consumption: StockConsumption | null, current: LiveStock) => StockUndoPlan,
  ): Promise<StockUndoPlan | null> {
    return this.prisma.$transaction(async (tx) => {
      const project = await lockProject(tx, projectId);
      if (!project) return null;
      const current = liveStockFromRows(await readStockRows(tx));
      const consumption = (project.stockConsumption ?? null) as unknown as StockConsumption | null;
      const plan = decide(consumption, current);

      await writeUndo(tx, current, plan);
      await tx.project.update({
        where: { id: projectId },
        data: { stockConsumption: Prisma.DbNull },
      });
      return plan;
    }, TRANSACTION_OPTIONS);
  }
}
