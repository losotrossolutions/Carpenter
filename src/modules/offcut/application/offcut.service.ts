import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Offcut } from '@prisma/client';
import { offcutSizeError } from '@core/stock';
import { materialsToCatalog } from '../../furniture/domain/furniture-core.mapper';
import { MaterialRepository } from '../../material/domain/material.repository';
import { OffcutRepository } from '../domain/offcut.repository';
import { CreateOffcutDto } from '../dto/create-offcut.dto';
import { UpdateOffcutDto } from '../dto/update-offcut.dto';

@Injectable()
export class OffcutService {
  constructor(
    private readonly offcutRepository: OffcutRepository,
    private readonly materialRepository: MaterialRepository,
  ) {}

  async create(dto: CreateOffcutDto): Promise<Offcut> {
    await this.ensureValidSize(dto.materialId, dto.lengthM, dto.widthM);
    return this.offcutRepository.create({
      materialId: dto.materialId,
      lengthM: dto.lengthM,
      widthM: dto.widthM,
      qty: dto.qty,
      note: dto.note,
    });
  }

  findAll(materialId?: string): Promise<Offcut[]> {
    return this.offcutRepository.findAll(materialId);
  }

  async findOne(id: string): Promise<Offcut> {
    const offcut = await this.offcutRepository.findById(id);
    if (!offcut) {
      throw new NotFoundException(`Offcut with id ${id} not found`);
    }
    return offcut;
  }

  async update(id: string, dto: UpdateOffcutDto): Promise<Offcut> {
    const current = await this.findOne(id);
    await this.ensureValidSize(
      dto.materialId ?? current.materialId,
      dto.lengthM ?? current.lengthM,
      dto.widthM ?? current.widthM,
    );
    return this.offcutRepository.update(id, dto);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.offcutRepository.delete(id);
  }

  /** The board must exist and the sides must fit its sheet. */
  private async ensureValidSize(materialId: string, lengthM: number, widthM: number) {
    const material = await this.materialRepository.findById(materialId);
    if (!material) {
      throw new BadRequestException(`Material with id ${materialId} not found`);
    }
    const error = offcutSizeError(materialsToCatalog([material])[0], lengthM, widthM);
    if (error) {
      throw new BadRequestException(`Offcut ${lengthM} x ${widthM} m is ${error} for its board`);
    }
  }
}
