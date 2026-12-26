import { PartialType } from '@nestjs/mapped-types';
import { CreateHardwareDto } from './create-hardware.dto';

/**
 * A null value is rejected (400) except for `code`, `lengthM`, `family`, `sideClearanceM`,
 * `supplierId`, `supplierCode` and `packQty`, which can be cleared.
 */
export class UpdateHardwareDto extends PartialType(CreateHardwareDto, {
  skipNullProperties: false,
}) {}
