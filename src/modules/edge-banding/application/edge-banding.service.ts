import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EdgeBanding, Prisma } from '@prisma/client';
import { inUseConflict } from '../../furniture/application/in-use-conflict';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { EdgeBandingRepository } from '../domain/edge-banding.repository';
import { CreateEdgeBandingDto } from '../dto/create-edge-banding.dto';
import { UpdateEdgeBandingDto } from '../dto/update-edge-banding.dto';

@Injectable()
export class EdgeBandingService {
  constructor(
    private readonly edgeBandingRepository: EdgeBandingRepository,
    private readonly furnitureRepository: FurnitureRepository,
  ) {}

  async create(dto: CreateEdgeBandingDto): Promise<EdgeBanding> {
    try {
      return await this.edgeBandingRepository.create({
        name: dto.name,
        thickness: dto.thickness,
        pricePerMeter: dto.pricePerMeter,
        code: dto.code,
        height: dto.height,
        color: dto.color,
        discount: dto.discount,
      });
    } catch (e) {
      this.rethrowDuplicatedCode(e, dto.code);
      throw e;
    }
  }

  findAll(): Promise<EdgeBanding[]> {
    return this.edgeBandingRepository.findAll();
  }

  async findOne(id: string): Promise<EdgeBanding> {
    const edgeBanding = await this.edgeBandingRepository.findById(id);
    if (!edgeBanding) {
      throw new NotFoundException(`EdgeBanding with id ${id} not found`);
    }
    return edgeBanding;
  }

  async update(id: string, dto: UpdateEdgeBandingDto): Promise<EdgeBanding> {
    await this.ensureExists(id);
    try {
      return await this.edgeBandingRepository.update(id, dto);
    } catch (e) {
      this.rethrowDuplicatedCode(e, dto.code);
      throw e;
    }
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    const n = await this.furnitureRepository.countReferencingEdgeBanding(id);
    if (n > 0) {
      const usedBy = await this.furnitureRepository.findReferencingEdgeBanding(id);
      throw inUseConflict('EdgeBanding', id, n, usedBy);
    }
    await this.edgeBandingRepository.delete(id);
  }

  private rethrowDuplicatedCode(e: unknown, code: string | null | undefined): void {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new ConflictException(`EdgeBanding with code ${code} already exists`);
    }
  }

  private async ensureExists(id: string): Promise<void> {
    const exists = await this.edgeBandingRepository.findById(id);
    if (!exists) {
      throw new NotFoundException(`EdgeBanding with id ${id} not found`);
    }
  }
}
