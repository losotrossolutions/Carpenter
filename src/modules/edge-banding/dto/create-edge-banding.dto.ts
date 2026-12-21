import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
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
  @MaxLength(255)
  name: string;

  /** Thickness (m). */
  @IsNumber()
  @IsPositive()
  @Max(0.01)
  thickness: number;

  /** Price per linear meter (ARS). */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999.99)
  pricePerMeter: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  code?: string;

  /** Height (m). */
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @IsPositive()
  @Max(0.2)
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
