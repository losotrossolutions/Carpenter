import { NotFoundException } from '@nestjs/common';
import { Supplier } from '@prisma/client';
import {
  CreateSupplierData,
  SupplierRepository,
  UpdateSupplierData,
} from '../domain/supplier.repository';
import { SupplierService } from './supplier.service';

const MISSING_ID = '99999999-9999-4999-8999-999999999999';

type Item = { id: string; supplierId: string | null };

/** Repositorio en memoria: al borrar imita el `onDelete: SetNull` de los ítems del catálogo. */
class InMemorySupplierRepository extends SupplierRepository {
  readonly suppliers = new Map<string, Supplier>();
  readonly items: Item[] = [];
  private nextId = 1;

  async create(data: CreateSupplierData): Promise<Supplier> {
    const supplier: Supplier = {
      id: `s${this.nextId++}`,
      name: data.name,
      phone: data.phone ?? null,
      email: data.email ?? null,
      notes: data.notes ?? null,
      createdAt: new Date(0),
    };
    this.suppliers.set(supplier.id, supplier);
    return supplier;
  }

  async findAll(): Promise<Supplier[]> {
    return [...this.suppliers.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  async findById(id: string): Promise<Supplier | null> {
    return this.suppliers.get(id) ?? null;
  }

  async update(id: string, data: UpdateSupplierData): Promise<Supplier> {
    const updated = { ...this.suppliers.get(id)!, ...data };
    this.suppliers.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<void> {
    this.suppliers.delete(id);
    for (const item of this.items) {
      if (item.supplierId === id) item.supplierId = null;
    }
  }
}

function setup() {
  const repository = new InMemorySupplierRepository();
  return { repository, service: new SupplierService(repository) };
}

describe('SupplierService', () => {
  it('crea, lista, lee y actualiza proveedores; null borra los opcionales', async () => {
    const { service } = setup();
    const b = await service.create({ name: 'Herrajes B', phone: '123', notes: 'x' });
    await service.create({ name: 'Aserradero A' });

    expect((await service.findAll()).map((s) => s.name)).toEqual(['Aserradero A', 'Herrajes B']);
    await expect(service.findOne(b.id)).resolves.toMatchObject({ name: 'Herrajes B' });
    await expect(service.update(b.id, { phone: null })).resolves.toMatchObject({
      name: 'Herrajes B',
      phone: null,
      notes: 'x',
    });
  });

  it('responde 404 en findOne, update y remove de un proveedor inexistente', async () => {
    const { service, repository } = setup();
    const remove = jest.spyOn(repository, 'delete');
    const update = jest.spyOn(repository, 'update');
    const notFound = new NotFoundException(`Supplier with id ${MISSING_ID} not found`);

    await expect(service.findOne(MISSING_ID)).rejects.toThrow(notFound);
    await expect(service.update(MISSING_ID, { name: 'x' })).rejects.toThrow(notFound);
    await expect(service.remove(MISSING_ID)).rejects.toThrow(notFound);
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('borrar un proveedor deja sus ítems con supplierId null', async () => {
    const { service, repository } = setup();
    const a = await service.create({ name: 'A' });
    const b = await service.create({ name: 'B' });
    repository.items.push({ id: 'm1', supplierId: a.id }, { id: 'h1', supplierId: b.id });

    await service.remove(a.id);

    expect(repository.items.map((i) => i.supplierId)).toEqual([null, b.id]);
    await expect(service.findAll()).resolves.toHaveLength(1);
  });
});
