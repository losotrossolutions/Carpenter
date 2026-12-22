import { CUT_LAYOUT_LIMITS } from '@core/cutLayout';
import { Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { QuoteSettingsDto } from './quote-settings.dto';

export class CreateProjectDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  /** Saw kerf (m). Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @Min(CUT_LAYOUT_LIMITS.sawKerfM.min)
  @Max(CUT_LAYOUT_LIMITS.sawKerfM.max)
  sawKerfM?: number;

  /** Board trim (m). Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @Min(CUT_LAYOUT_LIMITS.boardTrimM.min)
  @Max(CUT_LAYOUT_LIMITS.boardTrimM.max)
  boardTrimM?: number;

  /** Client data: null clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  clientName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  clientPhone?: string | null;

  /** Free text: the form saves while typing, so a partial address must not be rejected. */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  clientEmail?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  clientAddress?: string | null;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => QuoteSettingsDto)
  quoteSettings?: QuoteSettingsDto;
}
