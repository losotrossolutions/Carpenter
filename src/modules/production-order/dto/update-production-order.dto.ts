import { PartialType, PickType } from '@nestjs/mapped-types';
import { CreateProductionOrderDto } from './create-production-order.dto';

/** A null value is rejected (400) except for note, which it clears. */
export class UpdateProductionOrderDto extends PartialType(
  PickType(CreateProductionOrderDto, ['dueDate', 'note'] as const),
  { skipNullProperties: false },
) {}
