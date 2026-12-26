import { Hardware, Prisma } from '@prisma/client';

export type CreateHardwareData = {
  name: string;
  kind: string;
  price: Prisma.Decimal | number | string;
  code?: string;
  unit?: string;
  lengthM?: number;
  family?: string;
  sideClearanceM?: number;
  /** null = the engine defaults. */
  drilling?: Prisma.InputJsonValue | null;
  supplierId?: string | null;
  supplierCode?: string | null;
  packQty?: number | null;
  stockQty?: number;
};

export type UpdateHardwareData = {
  name?: string;
  kind?: string;
  price?: Prisma.Decimal | number | string;
  unit?: string;
  /** null clears the code. */
  code?: string | null;
  /** null clears the slide fields. */
  lengthM?: number | null;
  family?: string | null;
  sideClearanceM?: number | null;
  /** null goes back to the engine defaults. */
  drilling?: Prisma.InputJsonValue | null;
  supplierId?: string | null;
  supplierCode?: string | null;
  packQty?: number | null;
  stockQty?: number;
};

export abstract class HardwareRepository {
  abstract create(data: CreateHardwareData): Promise<Hardware>;
  abstract findAll(): Promise<Hardware[]>;
  abstract findById(id: string): Promise<Hardware | null>;
  abstract update(id: string, data: UpdateHardwareData): Promise<Hardware>;
  abstract delete(id: string): Promise<void>;
}
