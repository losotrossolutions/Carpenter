import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateFurnitureDto } from './create-furniture.dto';

/** A null value is rejected (400) except for `name`, which keeps its own `@IsOptional`. */
export class UpdateFurnitureDto extends PartialType(
  OmitType(CreateFurnitureDto, ['id', 'projectId'] as const),
  { skipNullProperties: false },
) {}
