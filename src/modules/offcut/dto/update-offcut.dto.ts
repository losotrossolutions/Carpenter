import { PartialType } from '@nestjs/mapped-types';
import { CreateOffcutDto } from './create-offcut.dto';

/** A null value is rejected (400) except for note, which it clears. */
export class UpdateOffcutDto extends PartialType(CreateOffcutDto, {
  skipNullProperties: false,
}) {}
