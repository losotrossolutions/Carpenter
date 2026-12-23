import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Hardware, Prisma } from '@prisma/client';
import { inUseConflict } from '../../furniture/application/in-use-conflict';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { HardwareRepository } from '../domain/hardware.repository';
import { CreateHardwareDto } from '../dto/create-hardware.dto';
import { UpdateHardwareDto } from '../dto/update-hardware.dto';

type SlideFields = {
  kind: string;
  lengthM?: number | null;
  family?: string | null;
  sideClearanceM?: number | null;
};

@Injectable()
export class HardwareService {
  constructor(
    private readonly hardwareRepository: HardwareRepository,
    private readonly furnitureRepository: FurnitureRepository,
  ) {}

  async create(dto: CreateHardwareDto): Promise<Hardware> {
    this.ensureSlideFields(dto);
    try {
      return await this.hardwareRepository.create({
        name: dto.name,
        kind: dto.kind,
        price: dto.price,
        code: dto.code,
        unit: dto.unit,
        lengthM: dto.lengthM,
        family: dto.family,
        sideClearanceM: dto.sideClearanceM,
      });
    } catch (e) {
      this.rethrowDuplicatedCode(e, dto.code);
      throw e;
    }
  }

  findAll(): Promise<Hardware[]> {
    return this.hardwareRepository.findAll();
  }

  async findOne(id: string): Promise<Hardware> {
    const hardware = await this.hardwareRepository.findById(id);
    if (!hardware) {
      throw new NotFoundException(`Hardware with id ${id} not found`);
    }
    return hardware;
  }

  async update(id: string, dto: UpdateHardwareDto): Promise<Hardware> {
    const stored = await this.findOne(id);
    // Cross-check on the row as it will be saved: the stored values with the patch on top.
    this.ensureSlideFields({
      kind: dto.kind ?? stored.kind,
      lengthM: dto.lengthM === undefined ? stored.lengthM : dto.lengthM,
      family: dto.family === undefined ? stored.family : dto.family,
      sideClearanceM:
        dto.sideClearanceM === undefined ? stored.sideClearanceM : dto.sideClearanceM,
    });
    try {
      return await this.hardwareRepository.update(id, dto);
    } catch (e) {
      this.rethrowDuplicatedCode(e, dto.code);
      throw e;
    }
  }

  async remove(id: string): Promise<void> {
    const hardware = await this.findOne(id);
    const usage = { id: hardware.id, kind: hardware.kind, family: hardware.family };
    const n = await this.furnitureRepository.countReferencingHardware(usage);
    if (n > 0) {
      const usedBy = await this.furnitureRepository.findReferencingHardware(usage);
      throw inUseConflict('Hardware', id, n, usedBy);
    }
    await this.hardwareRepository.delete(id);
  }

  /** A slide needs its length, family and side clearance; other kinds must leave them empty. */
  private ensureSlideFields(fields: SlideFields): void {
    if (fields.kind !== 'slide') {
      if (fields.lengthM != null || fields.family != null || fields.sideClearanceM != null) {
        throw new BadRequestException('Only a slide can have lengthM, family or sideClearanceM');
      }
      return;
    }
    if (
      fields.lengthM == null ||
      fields.family == null ||
      fields.sideClearanceM == null
    ) {
      throw new BadRequestException('A slide needs lengthM, family and sideClearanceM');
    }
  }

  private rethrowDuplicatedCode(e: unknown, code: string | null | undefined): void {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new ConflictException(`Hardware with code ${code} already exists`);
    }
  }
}
