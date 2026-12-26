import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Material, Prisma } from '@prisma/client';
import { inUseConflict } from '../../furniture/application/in-use-conflict';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { SupplierRepository } from '../../supplier/domain/supplier.repository';
import { CreateMaterialDto } from '../dto/create-material.dto';
import { UpdateMaterialDto } from '../dto/update-material.dto';
import { MaterialRepository } from '../domain/material.repository';

@Injectable()
export class MaterialService {
  constructor(
    private readonly materialRepository: MaterialRepository,
    private readonly furnitureRepository: FurnitureRepository,
    private readonly supplierRepository: SupplierRepository,
  ) {}

  async create(dto: CreateMaterialDto): Promise<Material> {
    await this.ensureSupplierExists(dto.supplierId);
    try {
      return await this.materialRepository.create({
        name: dto.name,
        price: dto.price,
        code: dto.code,
        color: dto.color,
        thickness: dto.thickness,
        boardWidth: dto.boardWidth,
        boardHeight: dto.boardHeight,
        hasGrain: dto.hasGrain,
        supplierId: dto.supplierId,
        supplierCode: dto.supplierCode,
        stockSheets: dto.stockSheets,
      });
    } catch (e) {
      this.rethrowDuplicatedCode(e, dto.code);
      throw e;
    }
  }

  findAll(): Promise<Material[]> {
    return this.materialRepository.findAll();
  }

  async findOne(id: string): Promise<Material> {
    const material = await this.materialRepository.findById(id);
    if (!material) {
      throw new NotFoundException(`Material with id ${id} not found`);
    }
    return material;
  }

  async update(id: string, dto: UpdateMaterialDto): Promise<Material> {
    await this.ensureExists(id);
    await this.ensureSupplierExists(dto.supplierId);
    try {
      return await this.materialRepository.update(id, dto);
    } catch (e) {
      this.rethrowDuplicatedCode(e, dto.code);
      throw e;
    }
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    const n = await this.furnitureRepository.countReferencingMaterial(id);
    if (n > 0) {
      const usedBy = await this.furnitureRepository.findReferencingMaterial(id);
      throw inUseConflict('Material', id, n, usedBy);
    }
    await this.materialRepository.delete(id);
  }

  /** null or absent needs no lookup: it clears the supplier or leaves it as it is. */
  private async ensureSupplierExists(supplierId: string | null | undefined): Promise<void> {
    if (supplierId == null) return;
    if (!(await this.supplierRepository.findById(supplierId))) {
      throw new BadRequestException(`Supplier with id ${supplierId} not found`);
    }
  }

  private rethrowDuplicatedCode(e: unknown, code: string | null | undefined): void {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new ConflictException(`Material with code ${code} already exists`);
    }
  }

  private async ensureExists(id: string): Promise<void> {
    const exists = await this.materialRepository.findById(id);
    if (!exists) {
      throw new NotFoundException(`Material with id ${id} not found`);
    }
  }
}
