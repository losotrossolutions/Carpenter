import { DRILLING_FIELD_LIMITS } from '@core/catalogLimits';
import type { HingeDrilling, SlideDrilling } from '@core/types';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Hardware, Prisma } from '@prisma/client';
import { inUseConflict } from '../../furniture/application/in-use-conflict';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { SupplierRepository } from '../../supplier/domain/supplier.repository';
import { HardwareRepository } from '../domain/hardware.repository';
import { CreateHardwareDto } from '../dto/create-hardware.dto';
import { HardwareDrillingDto } from '../dto/hardware-drilling.dto';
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
    private readonly supplierRepository: SupplierRepository,
  ) {}

  async create(dto: CreateHardwareDto): Promise<Hardware> {
    this.ensureSlideFields(dto);
    const drilling = this.toDrilling(dto.drilling);
    this.ensureDrilling(dto.kind, dto.lengthM, drilling);
    await this.ensureSupplierExists(dto.supplierId);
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
        drilling,
        supplierId: dto.supplierId,
        supplierCode: dto.supplierCode,
        packQty: dto.packQty,
        stockQty: dto.stockQty,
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
    const kind = dto.kind ?? stored.kind;
    const lengthM = dto.lengthM === undefined ? stored.lengthM : dto.lengthM;
    const drilling = this.toDrilling(dto.drilling);
    this.ensureSlideFields({
      kind,
      lengthM,
      family: dto.family === undefined ? stored.family : dto.family,
      sideClearanceM:
        dto.sideClearanceM === undefined ? stored.sideClearanceM : dto.sideClearanceM,
    });
    this.ensureDrilling(
      kind,
      lengthM,
      drilling === undefined ? (stored.drilling as HingeDrilling | SlideDrilling | null) : drilling,
    );
    await this.ensureSupplierExists(dto.supplierId);
    try {
      return await this.hardwareRepository.update(id, { ...dto, drilling });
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

  /** Plain object for the Json column (Prisma does not take the DTO instance). */
  private toDrilling(
    drilling: HardwareDrillingDto | null | undefined,
  ): HingeDrilling | SlideDrilling | null | undefined {
    return drilling ? { ...drilling } : drilling;
  }

  /**
   * Only hinges and slides take drilling, each with its own fields; slide holes go from the front
   * backwards and fall within the slide length.
   */
  private ensureDrilling(
    kind: string,
    lengthM: number | null | undefined,
    drilling: HingeDrilling | SlideDrilling | null | undefined,
  ): void {
    if (drilling == null) return;
    if (kind !== 'hinge' && kind !== 'slide') {
      throw new BadRequestException('Only a hinge or a slide can have drilling');
    }
    const allowed = Object.keys(DRILLING_FIELD_LIMITS[kind]);
    const foreign = Object.keys(drilling).filter((key) => !allowed.includes(key));
    if (foreign.length > 0) {
      throw new BadRequestException(`A ${kind} drilling cannot have ${foreign.join(', ')}`);
    }
    const holes = 'holesFromFrontM' in drilling ? drilling.holesFromFrontM : null;
    if (holes?.some((hole, i) => (i > 0 && hole <= holes[i - 1]) || hole >= (lengthM ?? 0))) {
      throw new BadRequestException(
        'holesFromFrontM must be increasing and shorter than the slide length',
      );
    }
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
      throw new ConflictException(`Hardware with code ${code} already exists`);
    }
  }
}
