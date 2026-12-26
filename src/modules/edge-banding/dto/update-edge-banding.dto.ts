import { PartialType } from '@nestjs/mapped-types';
import { CreateEdgeBandingDto } from './create-edge-banding.dto';

/**
 * A null value is rejected (400) except for `code`, `supplierId`, `supplierCode` and `rollLengthM`,
 * which can be cleared.
 */
export class UpdateEdgeBandingDto extends PartialType(CreateEdgeBandingDto, {
  skipNullProperties: false,
}) {}
