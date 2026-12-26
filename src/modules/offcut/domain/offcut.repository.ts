import { Offcut } from '@prisma/client';

export type CreateOffcutData = {
  materialId: string;
  lengthM: number;
  widthM: number;
  qty?: number;
  note?: string | null;
};

export type UpdateOffcutData = Partial<CreateOffcutData>;

export abstract class OffcutRepository {
  abstract create(data: CreateOffcutData): Promise<Offcut>;
  /** Ordered by board (catalog order), area and id. */
  abstract findAll(materialId?: string): Promise<Offcut[]>;
  abstract findById(id: string): Promise<Offcut | null>;
  abstract update(id: string, data: UpdateOffcutData): Promise<Offcut>;
  abstract delete(id: string): Promise<void>;
}
