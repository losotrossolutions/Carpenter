import { Module as ModuleEntity } from '@prisma/client';

export type CreateModuleItemData = {
  roomId: string;
  type: string;
  width: number;
  height: number;
  depth: number;
  materialId: string;
  posX?: number;
  posZ?: number;
};

export type UpdateModuleItemData = Partial<CreateModuleItemData>;

export abstract class ModuleItemRepository {
  abstract create(data: CreateModuleItemData): Promise<ModuleEntity>;
  abstract findAll(): Promise<ModuleEntity[]>;
  abstract findById(id: string): Promise<ModuleEntity | null>;
  abstract update(id: string, data: UpdateModuleItemData): Promise<ModuleEntity>;
  abstract delete(id: string): Promise<void>;
}
