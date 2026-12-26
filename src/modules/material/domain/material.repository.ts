import { Material, Prisma } from '@prisma/client';

export type CreateMaterialData = {
  name: string;
  price: Prisma.Decimal | number | string;
  code?: string;
  color?: string;
  thickness?: number;
  boardWidth?: number;
  boardHeight?: number;
  hasGrain?: boolean;
  supplierId?: string | null;
  supplierCode?: string | null;
  stockSheets?: number;
};

export type UpdateMaterialData = {
  name?: string;
  price?: Prisma.Decimal | number | string;
  code?: string;
  color?: string;
  thickness?: number;
  boardWidth?: number;
  boardHeight?: number;
  hasGrain?: boolean;
  supplierId?: string | null;
  supplierCode?: string | null;
  stockSheets?: number;
};

export abstract class MaterialRepository {
  abstract create(data: CreateMaterialData): Promise<Material>;
  abstract findAll(): Promise<Material[]>;
  abstract findById(id: string): Promise<Material | null>;
  abstract update(id: string, data: UpdateMaterialData): Promise<Material>;
  abstract delete(id: string): Promise<void>;
}
