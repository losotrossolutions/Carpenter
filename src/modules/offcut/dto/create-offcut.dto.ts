import { CATALOG_LIMITS } from '@core/catalogLimits';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateOffcutDto {
  @IsUUID()
  materialId: string;

  /** Side along the grain, in m; its limits depend on the board and are checked by the service. */
  @IsNumber()
  lengthM: number;

  @IsNumber()
  widthM: number;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(CATALOG_LIMITS.offcut.qty.min)
  @Max(CATALOG_LIMITS.offcut.qty.max)
  qty?: number;

  /** null clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(CATALOG_LIMITS.offcut.note.max)
  note?: string | null;
}
