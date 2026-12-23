import { CATALOG_LIMITS } from '@core/catalogLimits';
import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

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
}
