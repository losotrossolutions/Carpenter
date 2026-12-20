import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Furniture, Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { FurnitureRepository, UpdateFurnitureData } from '../domain/furniture.repository';
import { CreateFurnitureDto, FurnitureMaterialConfigDto } from '../dto/create-furniture.dto';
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
    await this.ensureMaterialsExist(dto.materialConfig);
    try {
      return await this.furnitureRepository.create({
        id: dto.id,
        projectId: dto.projectId,
        type: dto.type,
        name: dto.name,
        width: dto.width,
        height: dto.height,
        depth: dto.depth,
        thickness: dto.thickness,
        hasBackPanel: dto.hasBackPanel,
        posX: dto.posX,
        posZ: dto.posZ,
        frameColor: dto.frameColor,
        compartments: toPlain(dto.compartments),
        materialConfig: toPlain(dto.materialConfig),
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

  async update(id: string, dto: UpdateFurnitureDto): Promise<Furniture> {
    await this.findOne(id);
    if (dto.materialConfig) {
      await this.ensureMaterialsExist(dto.materialConfig);
    }
    const data: UpdateFurnitureData = {
      type: dto.type,
      name: dto.name,
      width: dto.width,
      height: dto.height,
      depth: dto.depth,
      thickness: dto.thickness,
      hasBackPanel: dto.hasBackPanel,
      posX: dto.posX,
      posZ: dto.posZ,
      frameColor: dto.frameColor,
      compartments: dto.compartments ? toPlain(dto.compartments) : undefined,
      materialConfig: dto.materialConfig ? toPlain(dto.materialConfig) : undefined,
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

  private async ensureMaterialsExist(config: FurnitureMaterialConfigDto): Promise<void> {
    const wanted = new Set<string>([
      config.defaultMaterialId,
      ...Object.values(config.overrides.panels),
      ...Object.values(config.overrides.shelves),
      ...Object.values(config.overrides.compartments),
    ]);
    const found = await this.prisma.material.findMany({
      where: { id: { in: [...wanted] } },
      select: { id: true },
    });
    const foundIds = new Set(found.map((m) => m.id));
    for (const id of wanted) {
      if (!foundIds.has(id)) {
        throw new BadRequestException(`Material with id ${id} not found`);
      }
    }
  }
}

/** Returns the Prisma known-error code, if any. */
function prismaCode(e: unknown): string | undefined {
  return e instanceof Prisma.PrismaClientKnownRequestError ? e.code : undefined;
}

/** Converts class-transformer instances into plain JSON values for the Prisma Json columns. */
function toPlain(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
