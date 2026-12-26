import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Furniture, Prisma } from '@prisma/client';
import { buildCutList, CutPiece } from '@core/cutList';
import { cutLayoutPieces } from '@core/cutLayout';
import type { CutLayoutGroup, CutLayoutSettings } from '@core/cutLayout';
import { CutListRow, CutListSummary, cutListSummary, groupCutList } from '@core/cutListGroup';
import { hardwareList, mergeHardwareLists } from '@core/hardware';
import type { HardwareItem } from '@core/hardware';
import { buildPieceLabels } from '@core/labels';
import type { PieceLabel } from '@core/labels';
import { buildPurchaseOrder } from '@core/purchaseOrder';
import type { PurchaseOrderDocument } from '@core/purchaseOrder';
import { resolveConstruction, withBackPanel } from '@core/construction';
import { normalizeFurnitureModule } from '@core/structure';
import type {
  EdgeConfig,
  FurnitureCatalog,
  FurnitureCompartment,
  FurnitureConstruction,
  FurnitureFronts,
  FurnitureMaterialConfig,
  FurnitureModule,
  HardwareConfig,
} from '@core/types';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { BusinessProfileService } from '../../business-profile/application/business-profile.service';
import {
  EDGE_BANDING_ORDER,
  HARDWARE_ORDER,
  MATERIAL_ORDER,
  SUPPLIER_ORDER,
} from '../domain/catalog-order';
import { buildCncExport, zipCncExport } from '../domain/cnc-export';
import { collectEdgeBandingIds } from '../domain/collect-edge-banding-ids';
import { collectMaterialIds } from '../domain/collect-material-ids';
import { furnitureToCoreModule, toFurnitureCatalog } from '../domain/furniture-core.mapper';
import { buildProjectLayout } from '../domain/project-layout';
import { purchaseOrderDocument } from '../domain/purchase-order-amounts';
import { sheetsCost } from '../domain/sheets-cost';
import { FurnitureRepository, UpdateFurnitureData } from '../domain/furniture.repository';
import {
  CreateFurnitureDto,
  FurnitureConstructionDto,
  FurnitureEdgeConfigDto,
  FurnitureHardwareConfigDto,
  FurnitureMaterialConfigDto,
} from '../dto/create-furniture.dto';
import { UpdateFurnitureDto } from '../dto/update-furniture.dto';

/** Shape of the stored Json columns: 3 = with fronts, 4 = with hardwareConfig. */
const SCHEMA_VERSION = 4;

/** A cut layout group with the data the cut layout page needs; the cost is a 2-decimal string. */
export type ProjectCutLayoutGroup = Omit<CutLayoutGroup, 'sheetsCost'> & {
  materialName: string;
  /** Pieces of the group by ref (`${moduleId}:${panelId}`). */
  pieces: ReturnType<typeof cutLayoutPieces>;
  sheetsCost: string;
};

export type ProjectCutLayout = { settings: CutLayoutSettings; groups: ProjectCutLayoutGroup[] };

/** One label per piece of the project's cut layout, in the layout order. */
export type ProjectLabels = { projectName: string; labels: PieceLabel[] };

export type ProjectCutList = {
  rows: CutListRow[];
  summary: CutListSummary;
  hardware: HardwareItem[];
};

@Injectable()
export class FurnitureService {
  constructor(
    private readonly furnitureRepository: FurnitureRepository,
    private readonly prisma: PrismaService,
    private readonly businessProfileService: BusinessProfileService,
  ) {}

  async create(dto: CreateFurnitureDto): Promise<Furniture> {
    await this.ensureProjectExists(dto.projectId);
    if (await this.furnitureRepository.findById(dto.id)) {
      throw new ConflictException(`Furniture with id ${dto.id} already exists`);
    }
    const catalog = await this.loadCatalog(
      dto.materialConfig,
      dto.construction,
      dto.edgeConfig,
      dto.hardwareConfig,
    );
    const mod =normalizeFurnitureModule(
      {
        id: dto.id,
        type: dto.type as FurnitureModule['type'],
        width: dto.width,
        height: dto.height,
        depth: dto.depth,
        thickness: dto.thickness,
        hasBackPanel: dto.hasBackPanel,
        posX: dto.posX,
        posZ: dto.posZ,
        frameColor: dto.frameColor,
        compartments: dto.compartments as FurnitureCompartment[],
        materialConfig: dto.materialConfig as FurnitureMaterialConfig,
        construction: dto.construction as FurnitureConstruction | undefined,
        edgeConfig: dto.edgeConfig as EdgeConfig | undefined,
        fronts: dto.fronts as FurnitureFronts | undefined,
        hardwareConfig: dto.hardwareConfig as HardwareConfig | undefined,
      },
      catalog,
    );
    try {
      return await this.furnitureRepository.create({
        id: dto.id,
        projectId: dto.projectId,
        type: dto.type,
        name: dto.name,
        width: mod.width,
        height: mod.height,
        depth: mod.depth,
        thickness: mod.thickness,
        hasBackPanel: mod.hasBackPanel,
        posX: dto.posX,
        posZ: dto.posZ,
        frameColor: dto.frameColor,
        compartments: toPlain(mod.compartments),
        materialConfig: toPlain(mod.materialConfig),
        construction: toPlain(mod.construction),
        edgeConfig: toPlain(mod.edgeConfig),
        fronts: toPlain(mod.fronts),
        hardwareConfig: toPlain(mod.hardwareConfig),
        laborMinutesOverride: dto.laborMinutesOverride,
        schemaVersion: SCHEMA_VERSION,
      });
    } catch (e) {
      if (prismaCode(e) === 'P2002') {
        throw new ConflictException(`Furniture with id ${dto.id} already exists`);
      }
      if (prismaCode(e) === 'P2003') {
        throw new NotFoundException(`Project with id ${dto.projectId} not found`);
      }
      throw e;
    }
  }

  async findAllByProject(projectId: string): Promise<Furniture[]> {
    return this.furnitureRepository.findAllByProject(projectId);
  }

  async findOne(id: string): Promise<Furniture> {
    const furniture = await this.furnitureRepository.findById(id);
    if (!furniture) {
      throw new NotFoundException(`Furniture with id ${id} not found`);
    }
    return furniture;
  }

  /** Cut list of the stored furniture, built from its normalized module. */
  async getCutList(id: string): Promise<CutPiece[]> {
    const furniture = await this.findOne(id);
    const catalog = await this.loadCatalog();
    return buildCutList(furnitureToCoreModule(furniture, catalog), catalog);
  }

  /** Grouped cut list and totals of all the furniture of a project. */
  async getProjectCutList(projectId: string): Promise<ProjectCutList> {
    await this.ensureProjectExists(projectId);
    const [furniture, catalog] = await Promise.all([
      this.furnitureRepository.findAllByProject(projectId),
      this.loadCatalog(),
    ]);
    const modules = furniture.map((f) => furnitureToCoreModule(f, catalog));
    const rows = groupCutList(
      modules.flatMap((m) => buildCutList(m, catalog)),
      catalog,
    );
    return {
      rows,
      summary: cutListSummary(rows, catalog),
      hardware: mergeHardwareLists(modules.map((m) => hardwareList(m, catalog))),
    };
  }

  /**
   * Multi-board cut layout of all the furniture of a project, with the project's saw kerf and
   * board trim. Each group adds the material name, the pieces by ref and the whole-boards cost
   * (Decimal, rounded once); the engine's own cost is ignored.
   */
  async getProjectCutLayout(projectId: string): Promise<ProjectCutLayout> {
    const { modules, catalog, layout } = await this.loadProjectLayout(projectId);
    const allPieces = cutLayoutPieces(modules, catalog);
    const groups = layout.groups.map((group): ProjectCutLayoutGroup => {
      const board = catalog.boards.find((b) => b.id === group.materialId);
      const pieces: ProjectCutLayoutGroup['pieces'] = {};
      for (const ref of Object.keys(group.pieceNumbers)) {
        if (allPieces[ref]) pieces[ref] = allPieces[ref];
      }
      return {
        ...group,
        materialName: board?.name ?? group.materialId,
        pieces,
        sheetsCost: sheetsCost(group.newSheets, group.sheet, board?.pricePerM2 ?? 0),
      };
    });
    return { settings: layout.settings, groups };
  }

  /** Piece labels of all the furniture of a project, numbered like its cut layout. */
  async getProjectLabels(projectId: string): Promise<ProjectLabels> {
    const { project, modules, catalog, layout } = await this.loadProjectLayout(projectId);
    return { projectName: project.name, labels: buildPieceLabels(modules, catalog, layout) };
  }

  /** ZIP with the DXF files of the project's cut layout (400 without furniture). */
  async getProjectCncExport(projectId: string): Promise<{ fileName: string; data: Uint8Array }> {
    const { project, modules, catalog, layout } = await this.loadProjectLayout(projectId);
    if (modules.length === 0) {
      throw new BadRequestException('Project has no furniture');
    }
    const { fileName, files } = buildCncExport(project.name, modules, catalog, layout);
    return { fileName, data: zipCncExport(files) };
  }

  /** Shopping list of the project by supplier, with the same layout as its cut layout. */
  async getPurchaseOrder(projectId: string): Promise<PurchaseOrderDocument> {
    const { project, modules, catalog, stock, layout } = await this.loadProjectLayout(projectId);
    const [suppliers, business] = await Promise.all([
      this.prisma.supplier.findMany({ orderBy: SUPPLIER_ORDER }),
      this.businessProfileService.get(),
    ]);
    const supplierIds = suppliers.map((s) => s.id);
    return purchaseOrderDocument(
      buildPurchaseOrder(modules, catalog, layout, supplierIds, stock),
      catalog,
      suppliers,
      project.name,
      business.name,
      modules.length,
    );
  }

  /**
   * Project (404 if missing), its modules, the catalog, the stock it uses and the cut layout with
   * its settings. Offcuts are only read when the layout uses the current stock.
   */
  private async loadProjectLayout(projectId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException(`Project with id ${projectId} not found`);
    }
    const readsOffcuts = project.useStock && !project.stockConsumption;
    const [furniture, rows, offcuts] = await Promise.all([
      this.furnitureRepository.findAllByProject(projectId),
      this.findCatalogRows(),
      readsOffcuts ? this.prisma.offcut.findMany() : [],
    ]);
    return { project, ...buildProjectLayout({ project, furniture, offcuts, ...rows }) };
  }

  /** The three catalog tables, in the order their GET returns them. */
  private async findCatalogRows() {
    const [materials, edgeBandings, hardware] = await Promise.all([
      this.prisma.material.findMany({ orderBy: MATERIAL_ORDER }),
      this.prisma.edgeBanding.findMany({ orderBy: EDGE_BANDING_ORDER }),
      this.prisma.hardware.findMany({ orderBy: HARDWARE_ORDER }),
    ]);
    return { materials, edgeBandings, hardware };
  }

  async update(id: string, dto: UpdateFurnitureDto): Promise<Furniture> {
    const current = await this.findOne(id);
    const catalog = await this.loadCatalog(
      dto.materialConfig,
      dto.construction,
      dto.edgeConfig,
      dto.hardwareConfig,
    );
    const stored = resolveConstruction({
      construction: current.construction as unknown as FurnitureConstruction,
      hasBackPanel: current.hasBackPanel,
    });
    // A client that only knows hasBackPanel still works: it toggles the stored back panel.
    // An explicit construction always wins over hasBackPanel.
    const construction = dto.construction
      ? (dto.construction as FurnitureConstruction)
      : dto.hasBackPanel === undefined
        ? stored
        : withBackPanel(stored, dto.hasBackPanel);
    const mod = normalizeFurnitureModule(
      {
        id,
        type: (dto.type ?? current.type) as FurnitureModule['type'],
        width: dto.width ?? current.width,
        height: dto.height ?? current.height,
        depth: dto.depth ?? current.depth,
        thickness: dto.thickness ?? current.thickness,
        hasBackPanel: construction.back.type !== 'none',
        construction,
        posX: dto.posX ?? current.posX,
        posZ: dto.posZ ?? current.posZ,
        frameColor: dto.frameColor ?? current.frameColor,
        compartments: (dto.compartments ?? current.compartments) as unknown as FurnitureCompartment[],
        materialConfig: (dto.materialConfig ??
          current.materialConfig) as unknown as FurnitureMaterialConfig,
        edgeConfig: (dto.edgeConfig ?? current.edgeConfig) as unknown as EdgeConfig,
        fronts: (dto.fronts ?? current.fronts) as unknown as FurnitureFronts,
        hardwareConfig: (dto.hardwareConfig ?? current.hardwareConfig) as unknown as HardwareConfig,
      },
      catalog,
    );
    // Geometry fields, construction, hasBackPanel, edgeConfig and fronts are always saved
    // normalized and together (they must never contradict, e.g. overrides of removed panels are
    // dropped and front zones are rescaled when the height changes); the
    // rest only when sent, so a concurrent PATCH of another field is not overwritten.
    const data: UpdateFurnitureData = {
      type: dto.type,
      name: dto.name,
      width: mod.width,
      height: mod.height,
      depth: mod.depth,
      thickness: mod.thickness,
      hasBackPanel: mod.hasBackPanel,
      posX: dto.posX,
      posZ: dto.posZ,
      frameColor: dto.frameColor,
      compartments: toPlain(mod.compartments),
      materialConfig: toPlain(mod.materialConfig),
      construction: toPlain(mod.construction),
      edgeConfig: toPlain(mod.edgeConfig),
      fronts: toPlain(mod.fronts),
      hardwareConfig: toPlain(mod.hardwareConfig),
      laborMinutesOverride: dto.laborMinutesOverride,
      schemaVersion: SCHEMA_VERSION,
    };
    try {
      return await this.furnitureRepository.update(id, data);
    } catch (e) {
      if (prismaCode(e) === 'P2025') {
        throw new NotFoundException(`Furniture with id ${id} not found`);
      }
      throw e;
    }
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    try {
      await this.furnitureRepository.delete(id);
    } catch (e) {
      if (prismaCode(e) === 'P2025') {
        throw new NotFoundException(`Furniture with id ${id} not found`);
      }
      throw e;
    }
  }

  private async ensureProjectExists(projectId: string): Promise<void> {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException(`Project with id ${projectId} not found`);
    }
  }

  /**
   * Loads the whole material and edge banding catalog in the order GET /materials returns it (the
   * default material is the first body board, see isBodyBoard) and, when a config is given,
   * checks that its materials and edge bandings exist.
   */
  private async loadCatalog(
    config?: FurnitureMaterialConfigDto,
    construction?: FurnitureConstructionDto,
    edgeConfig?: FurnitureEdgeConfigDto,
    hardwareConfig?: FurnitureHardwareConfigDto,
  ): Promise<FurnitureCatalog> {
    const { materials, edgeBandings, hardware } = await this.findCatalogRows();
    const ids = new Set<string>(config ? collectMaterialIds(config, construction) : []);
    if (!config) {
      // PATCH without materialConfig: the construction's materials are still checked.
      if (construction?.back?.materialId) ids.add(construction.back.materialId);
      if (construction?.drawers?.boxMaterialId) ids.add(construction.drawers.boxMaterialId);
    }
    const known = new Set(materials.map((m) => m.id));
    for (const id of ids) {
      if (!known.has(id)) {
        throw new BadRequestException(`Material with id ${id} not found`);
      }
    }
    const knownEdges = new Set(edgeBandings.map((e) => e.id));
    for (const id of edgeConfig ? collectEdgeBandingIds(edgeConfig) : []) {
      if (!knownEdges.has(id)) {
        throw new BadRequestException(`EdgeBanding with id ${id} not found`);
      }
    }
    if (hardwareConfig) {
      for (const [id, kind] of [
        [hardwareConfig.hingeId, 'hinge'],
        [hardwareConfig.handleId, 'handle'],
      ] as const) {
        if (!id) continue;
        const row = hardware.find((h) => h.id === id);
        if (!row) throw new BadRequestException(`Hardware with id ${id} not found`);
        if (row.kind !== kind) {
          throw new BadRequestException(`Hardware with id ${id} is not a ${kind}`);
        }
      }
      const family = hardwareConfig.slideFamily;
      if (family && !hardware.some((h) => h.kind === 'slide' && h.family === family)) {
        throw new BadRequestException(`No slides with family ${family}`);
      }
    }
    return toFurnitureCatalog(materials, edgeBandings, hardware);
  }
}

/** Returns the Prisma known-error code, if any. */
function prismaCode(e: unknown): string | undefined {
  return e instanceof Prisma.PrismaClientKnownRequestError ? e.code : undefined;
}

/** Converts values into plain JSON for the Prisma Json columns. */
function toPlain(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
