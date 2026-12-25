import { QUOTE_LIMITS } from '@core/clientQuote';
import { QUOTE_DRAWINGS_SETTINGS, type QuoteDrawingsSetting } from '@core/furnitureDrawing';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class QuoteExtraDto {
  @IsUUID()
  id: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(QUOTE_LIMITS.extraDescription.max)
  description: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(QUOTE_LIMITS.extraAmount.min)
  @Max(QUOTE_LIMITS.extraAmount.max)
  amount: number;
}

/** Quote settings of a project: null or absent = the workshop's value. */
export class QuoteSettingsDto {
  @IsOptional()
  @IsNumber()
  @Min(QUOTE_LIMITS.marginPct.min)
  @Max(QUOTE_LIMITS.marginPct.max)
  marginPct?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(QUOTE_LIMITS.discountPct.min)
  @Max(QUOTE_LIMITS.discountPct.max)
  discountPct?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(QUOTE_LIMITS.vatRate.min)
  @Max(QUOTE_LIMITS.vatRate.max)
  vatRate?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(QUOTE_LIMITS.laborRatePerHour.min)
  @Max(QUOTE_LIMITS.laborRatePerHour.max)
  laborRatePerHour?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(QUOTE_LIMITS.validityDays.min)
  @Max(QUOTE_LIMITS.validityDays.max)
  validityDays?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(QUOTE_LIMITS.conditionsText.max)
  paymentTerms?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(QUOTE_LIMITS.conditionsText.max)
  deliveryTerms?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(QUOTE_LIMITS.conditionsText.max)
  notes?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(QUOTE_LIMITS.extras.max)
  @ValidateNested({ each: true })
  @Type(() => QuoteExtraDto)
  extras?: QuoteExtraDto[];

  @IsOptional()
  @IsIn(QUOTE_DRAWINGS_SETTINGS)
  drawings?: QuoteDrawingsSetting | null;
}
