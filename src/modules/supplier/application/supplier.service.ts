import { Injectable, NotFoundException } from '@nestjs/common';
import { Supplier } from '@prisma/client';
import { SupplierRepository } from '../domain/supplier.repository';
import { CreateSupplierDto } from '../dto/create-supplier.dto';
import { UpdateSupplierDto } from '../dto/update-supplier.dto';

@Injectable()
export class SupplierService {
  constructor(private readonly supplierRepository: SupplierRepository) {}

  create(dto: CreateSupplierDto): Promise<Supplier> {
    return this.supplierRepository.create({
      name: dto.name,
      phone: dto.phone,
      email: dto.email,
      notes: dto.notes,
    });
  }

  findAll(): Promise<Supplier[]> {
    return this.supplierRepository.findAll();
  }

  async findOne(id: string): Promise<Supplier> {
    const supplier = await this.supplierRepository.findById(id);
    if (!supplier) {
      throw new NotFoundException(`Supplier with id ${id} not found`);
    }
    return supplier;
  }

  async update(id: string, dto: UpdateSupplierDto): Promise<Supplier> {
    await this.ensureExists(id);
    return this.supplierRepository.update(id, dto);
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    await this.supplierRepository.delete(id);
  }

  private async ensureExists(id: string): Promise<void> {
    await this.findOne(id);
  }
}
