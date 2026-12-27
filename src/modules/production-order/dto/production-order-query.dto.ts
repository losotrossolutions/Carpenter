import { PRODUCTION_STATUSES, type ProductionStatus } from '@core/production';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

export class ProductionOrderQueryDto {
  /** One or several stages separated by commas; without it, all of them. */
  @IsOptional()
  @Type(() => String)
  @Transform(({ obj }) =>
    obj.status === undefined ? undefined : [obj.status].flat().join(',').split(','),
  )
  @IsIn(PRODUCTION_STATUSES, { each: true })
  status?: ProductionStatus[];

  @IsOptional()
  @IsUUID()
  projectId?: string;
}
