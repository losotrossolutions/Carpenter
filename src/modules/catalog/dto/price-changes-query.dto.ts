import { IsIn, IsUUID } from 'class-validator';
import type { CatalogEntity } from '@core/catalogLimits';

const ENTITIES: CatalogEntity[] = ['material', 'edgeBanding', 'hardware'];

export class PriceChangesQueryDto {
  @IsIn(ENTITIES)
  entity: CatalogEntity;

  @IsUUID()
  entityId: string;
}
