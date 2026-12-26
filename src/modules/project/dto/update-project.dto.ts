import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import { IsBoolean, ValidateIf } from 'class-validator';
import { CreateProjectDto } from './create-project.dto';

/** A null value is rejected (400), also for sawKerfM and boardTrimM. */
export class UpdateProjectDto extends PartialType(CreateProjectDto, {
  skipNullProperties: false,
}) {
  /**
   * Whether the cut layout and the purchase order use the workshop stock. Null is rejected (400);
   * the raw value is read so implicit conversion cannot turn "false" into true.
   */
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ obj }) => (obj as { useStock?: unknown }).useStock)
  @IsBoolean()
  useStock?: boolean;
}
