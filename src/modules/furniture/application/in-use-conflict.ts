import { ConflictException } from '@nestjs/common';
import type { UsedBy } from '../domain/furniture.repository';

/** 409 of a catalog item that cannot be deleted: how many items use it and which ones. */
export function inUseConflict(
  resource: string,
  id: string,
  total: number,
  usedBy: UsedBy[],
): ConflictException {
  return new ConflictException({
    message: `${resource} with id ${id} is used by ${total} furniture item(s)`,
    total,
    usedBy,
  });
}
