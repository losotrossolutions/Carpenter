import { PartialType } from '@nestjs/mapped-types';
import { CreateMaterialDto } from './create-material.dto';

/** A null value is rejected (400) for hasGrain, boardWidth, boardHeight and stockSheets; it clears the supplier fields. */
export class UpdateMaterialDto extends PartialType(CreateMaterialDto, {
  skipNullProperties: false,
}) {}
