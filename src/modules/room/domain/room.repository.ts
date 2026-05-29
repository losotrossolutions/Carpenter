import { Room } from '@prisma/client';

export type CreateRoomData = {
  projectId: string;
  width: number;
  height: number;
  depth: number;
};

export type UpdateRoomData = {
  projectId?: string;
  width?: number;
  height?: number;
  depth?: number;
};

export abstract class RoomRepository {
  abstract create(data: CreateRoomData): Promise<Room>;
  abstract findAll(): Promise<Room[]>;
  abstract findById(id: string): Promise<Room | null>;
  abstract update(id: string, data: UpdateRoomData): Promise<Room>;
  abstract delete(id: string): Promise<void>;
}
