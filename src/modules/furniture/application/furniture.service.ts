import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Furniture, Prisma } from '@prisma/client';
import { buildCutList, CutPiece } from '@core/cutList';
import { resolveConstruction, withBackPanel } from '@core/construction';
import { normalizeFurnitureModule } from '@core/structure';
import type {
  EdgeConfig,
  FurnitureCatalog,
  FurnitureCompartment,
  FurnitureConstruction,
  FurnitureMaterialConfig,
  FurnitureModule,
} from '@core/types';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { collectMaterialIds } from '../domain/collect-material-ids';
import { furnitureToCoreModule, toFurnitureCatalog } from '../domain/furniture-core.mapper';
import { FurnitureRepository, UpdateFurnitureData } from '../domain/furniture.repository';
import {
  CreateFurnitureDto,
  FurnitureConstructionDto,
  FurnitureMaterialConfigDto,
} from '../dto/create-furniture.dto';
import { UpdateFurnitureDto } from '../dto/update-furniture.dto';

@Injectable()
export class FurnitureService {
  constructor(
    private readonly furnitureRepository: FurnitureRepository,
    private readonly prisma: PrismaService,
  ) {}

  async create(dto: CreateFurnitureDto): Promise<Furniture> {
    await this.ensureProjectExists(dto.projectId);
    if (await this.furnitureRepository.findById(dto.id)) {
      throw new ConflictException(`Furniture with id ${dto.id} already exists`);
    }
    const catalog = await this.loadCatalog(dto.materialConfig, dto.construction);
    const mod = normalizeFurnitureModule(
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

  async update(id: string, dto: UpdateFurnitureDto): Promise<Furniture> {
    const current = await this.findOne(id);
    const catalog = await this.loadCatalog(dto.materialConfig, dto.construction);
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
        // Stored as is: saving edgeConfig through the API is not available yet.
        edgeConfig: current.edgeConfig as unknown as EdgeConfig,
      },
      catalog,
    );
    // Geometry fields, construction and hasBackPanel are always saved normalized and together
    // (they must never contradict); the rest only when sent, so a concurrent PATCH of another
    // field is not overwritten.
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
   * Loads the whole material and edge banding catalog in the order GET /materials returns it (the first one is
   * the default material) and, when a config is given, checks that its materials exist.
   */
  private async loadCatalog(
    config?: FurnitureMaterialConfigDto,
    construction?: FurnitureConstructionDto,
  ): Promise<FurnitureCatalog> {
    const [materials, edgeBandings] = await Promise.all([
      this.prisma.material.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
      this.prisma.edgeBanding.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
    ]);
    const ids = new Set<string>(config ? collectMaterialIds(config) : []);
    if (construction?.back.materialId) ids.add(construction.back.materialId);
    const known = new Set(materials.map((m) => m.id));
    for (const id of ids) {
      if (!known.has(id)) {
        throw new BadRequestException(`Material with id ${id} not found`);
      }
    }
    return toFurnitureCatalog(materials, edgeBandings);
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
