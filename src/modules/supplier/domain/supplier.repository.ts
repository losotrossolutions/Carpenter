import { Supplier } from '@prisma/client';

export type CreateSupplierData = {
  name: string;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
};

export type UpdateSupplierData = Partial<CreateSupplierData>;

export abstract class SupplierRepository {
  abstract create(data: CreateSupplierData): Promise<Supplier>;
  abstract findAll(): Promise<Supplier[]>;
  abstract findById(id: string): Promise<Supplier | null>;
  abstract update(id: string, data: UpdateSupplierData): Promise<Supplier>;
  abstract delete(id: string): Promise<void>;
}
