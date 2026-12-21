import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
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
  @MaxLength(255)
  name: string;

  @IsIn(HARDWARE_KINDS)
  kind: string;

  /** Price per sale unit (ARS). */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999.99)
  price: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  code?: string;

  /** Sale unit; a null is rejected in PATCH (it has a column default). */
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(HARDWARE_UNITS)
  unit?: string;

  /** Slides only: length (m). */
  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(2)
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
  @Min(0)
  @Max(0.05)
  sideClearanceM?: number;
}
