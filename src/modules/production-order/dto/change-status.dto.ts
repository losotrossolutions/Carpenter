import { PRODUCTION_LIMITS, PRODUCTION_STATUSES, type ProductionStatus } from '@core/production';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ChangeStatusDto {
  @IsIn(PRODUCTION_STATUSES)
  status: ProductionStatus;

  @IsOptional()
  @IsString()
  @MaxLength(PRODUCTION_LIMITS.note.max)
  note?: string | null;
}
