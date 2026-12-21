import { Injectable } from '@nestjs/common';
import { Hardware } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateHardwareData,
  HardwareRepository,
  UpdateHardwareData,
} from '../domain/hardware.repository';

@Injectable()
export class PrismaHardwareRepository extends HardwareRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateHardwareData): Promise<Hardware> {
    return this.prisma.hardware.create({ data });
  }

  findAll(): Promise<Hardware[]> {
    return this.prisma.hardware.findMany({
      orderBy: [{ kind: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    });
  }

  findById(id: string): Promise<Hardware | null> {
    return this.prisma.hardware.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateHardwareData): Promise<Hardware> {
    return this.prisma.hardware.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.hardware.delete({ where: { id } });
  }
}
