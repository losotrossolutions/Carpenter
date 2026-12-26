import { CATALOG_LIMITS } from '@core/catalogLimits';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateMaterialDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATALOG_LIMITS.name.max)
  name: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Min(CATALOG_LIMITS.price.min)
  @Max(CATALOG_LIMITS.price.max)
  price: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATALOG_LIMITS.code.max)
  code?: string;

  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;

  @IsOptional()
  @IsNumber()
  @Min(CATALOG_LIMITS.boardThicknessM.min)
  @Max(CATALOG_LIMITS.boardThicknessM.max)
  thickness?: number;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @Min(CATALOG_LIMITS.boardSideM.min)
  @Max(CATALOG_LIMITS.boardSideM.max)
  boardWidth?: number;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @Min(CATALOG_LIMITS.boardSideM.min)
  @Max(CATALOG_LIMITS.boardSideM.max)
  boardHeight?: number;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  hasGrain?: boolean;

  /** Supplier of the item; null clears it. */
  @IsOptional()
  @IsUUID()
  supplierId?: string | null;

  /** Article code at the supplier; null clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(CATALOG_LIMITS.supplierCode.max)
  supplierCode?: string | null;

  /** Whole sheets in stock; null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(CATALOG_LIMITS.stockSheets.min)
  @Max(CATALOG_LIMITS.stockSheets.max)
  stockSheets?: number;
}
