import { Injectable } from '@nestjs/common';
import { EdgeBanding } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateEdgeBandingData,
  EdgeBandingRepository,
  UpdateEdgeBandingData,
} from '../domain/edge-banding.repository';

@Injectable()
export class PrismaEdgeBandingRepository extends EdgeBandingRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateEdgeBandingData): Promise<EdgeBanding> {
    return this.prisma.edgeBanding.create({ data });
  }

  findAll(): Promise<EdgeBanding[]> {
    return this.prisma.edgeBanding.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] });
  }

  findById(id: string): Promise<EdgeBanding | null> {
    return this.prisma.edgeBanding.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateEdgeBandingData): Promise<EdgeBanding> {
    return this.prisma.edgeBanding.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.edgeBanding.delete({ where: { id } });
  }
}
