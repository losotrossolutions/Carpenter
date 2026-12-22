import { CUT_LAYOUT_LIMITS } from '@core/cutLayout';
import { IsNotEmpty, IsNumber, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';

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
}
