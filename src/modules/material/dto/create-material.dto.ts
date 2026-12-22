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

/** Limits (m) of each side of a commercial board. */
const BOARD_SIDE_MIN_M = 0.3;
const BOARD_SIDE_MAX_M = 4;

export class CreateMaterialDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Min(0)
  @Max(999_999_999.99)
  price: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  code?: string;

  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(1)
  thickness?: number;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @Min(BOARD_SIDE_MIN_M)
  @Max(BOARD_SIDE_MAX_M)
  boardWidth?: number;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @Min(BOARD_SIDE_MIN_M)
  @Max(BOARD_SIDE_MAX_M)
  boardHeight?: number;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  hasGrain?: boolean;
}
