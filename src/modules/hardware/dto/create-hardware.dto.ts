import { CATALOG_LIMITS } from '@core/catalogLimits';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { HardwareDrillingDto } from './hardware-drilling.dto';

export const HARDWARE_KINDS = ['hinge', 'slide', 'handle'] as const;
export const HARDWARE_UNITS = ['unit', 'pair'] as const;

export class CreateHardwareDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATALOG_LIMITS.name.max)
  name: string;

  @IsIn(HARDWARE_KINDS)
  kind: string;

  /** Price per sale unit (ARS). */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(CATALOG_LIMITS.price.min)
  @Max(CATALOG_LIMITS.price.max)
  price: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATALOG_LIMITS.code.max)
  code?: string;

  /** Sale unit; a null is rejected in PATCH (it has a column default). */
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(HARDWARE_UNITS)
  unit?: string;

  /** Slides only: length (m). */
  @IsOptional()
  @IsNumber()
  @Min(CATALOG_LIMITS.slideLengthM.min)
  @Max(CATALOG_LIMITS.slideLengthM.max)
  lengthM?: number;

  /** Slides only: family, e.g. "telescopica-45". */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  family?: string;

  /** Slides only: clearance per side between box and body (m). */
  @IsOptional()
  @IsNumber()
  @Min(CATALOG_LIMITS.sideClearanceM.min)
  @Max(CATALOG_LIMITS.sideClearanceM.max)
  sideClearanceM?: number;

  /** Hinges and slides only: drilling measures; null or absent = the engine defaults. */
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsObject()
  @ValidateNested()
  @Type(() => HardwareDrillingDto)
  drilling?: HardwareDrillingDto | null;

  /** Supplier of the item; null clears it. */
  @IsOptional()
  @IsUUID()
  supplierId?: string | null;

  /** Article code at the supplier; null clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(CATALOG_LIMITS.supplierCode.max)
  supplierCode?: string | null;

  /** Units or pairs per box; null = sold loose. */
  @IsOptional()
  @IsInt()
  @Min(CATALOG_LIMITS.packQty.min)
  @Max(CATALOG_LIMITS.packQty.max)
  packQty?: number | null;

  /** Stock in sale units (units or pairs); null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(CATALOG_LIMITS.stockQty.min)
  @Max(CATALOG_LIMITS.stockQty.max)
  stockQty?: number;
}
