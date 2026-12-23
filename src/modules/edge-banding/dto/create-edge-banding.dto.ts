import { CATALOG_LIMITS } from '@core/catalogLimits';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateEdgeBandingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATALOG_LIMITS.name.max)
  name: string;

  /** Thickness (m). */
  @IsNumber()
  @Min(CATALOG_LIMITS.edgeThicknessM.min)
  @Max(CATALOG_LIMITS.edgeThicknessM.max)
  thickness: number;

  /** Price per linear meter (ARS). */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(CATALOG_LIMITS.price.min)
  @Max(CATALOG_LIMITS.price.max)
  pricePerMeter: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATALOG_LIMITS.code.max)
  code?: string;

  /** Height (m). */
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @Min(CATALOG_LIMITS.edgeHeightM.min)
  @Max(CATALOG_LIMITS.edgeHeightM.max)
  height?: number;

  @ValidateIf((_, value) => value !== undefined)
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;

  /** Raw value is read so implicit conversion cannot turn "false" into true. */
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ obj }) => (obj as { discount?: unknown }).discount)
  @IsBoolean()
  discount?: boolean;
}
