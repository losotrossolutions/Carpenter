import { Injectable } from '@nestjs/common';
import { Supplier } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SUPPLIER_ORDER } from '../../furniture/domain/catalog-order';
import {
  CreateSupplierData,
  SupplierRepository,
  UpdateSupplierData,
} from '../domain/supplier.repository';

@Injectable()
export class PrismaSupplierRepository extends SupplierRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: CreateSupplierData): Promise<Supplier> {
    return this.prisma.supplier.create({ data });
  }

  findAll(): Promise<Supplier[]> {
    return this.prisma.supplier.findMany({ orderBy: SUPPLIER_ORDER });
  }

  findById(id: string): Promise<Supplier | null> {
    return this.prisma.supplier.findUnique({ where: { id } });
  }

  update(id: string, data: UpdateSupplierData): Promise<Supplier> {
    return this.prisma.supplier.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.supplier.delete({ where: { id } });
  }
}
