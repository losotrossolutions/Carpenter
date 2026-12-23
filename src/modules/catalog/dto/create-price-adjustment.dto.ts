import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  isUUID,
  Max,
  Min,
  ValidateBy,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { CATALOG_LIMITS } from '@core/catalogLimits';

/** `'all'` or a list of UUIDs. */
function IsTargetList(): PropertyDecorator {
  return ValidateBy({
    name: 'isTargetList',
    validator: {
      validate: (value) =>
        value === 'all' || (Array.isArray(value) && value.every((id) => isUUID(id))),
      defaultMessage: (args) => `${args?.property} must be 'all' or an array of UUIDs`,
    },
  });
}

/** At least one scope that is `'all'` or a non-empty list. */
function HasSomeTarget(): PropertyDecorator {
  return ValidateBy({
    name: 'hasSomeTarget',
    validator: {
      validate: (value) =>
        typeof value === 'object' &&
        value !== null &&
        Object.values(value).some(
          (target) => target === 'all' || (Array.isArray(target) && target.length > 0),
        ),
      defaultMessage: () => 'targets must include at least one non-empty scope',
    },
  });
}

export class CatalogTargetsDto {
  // Omit or valid: `@IsOptional()` would also let `null` through.
  @ValidateIf((_, value) => value !== undefined)
  @IsTargetList()
  materials?: 'all' | string[];

  @ValidateIf((_, value) => value !== undefined)
  @IsTargetList()
  edgeBandings?: 'all' | string[];

  @ValidateIf((_, value) => value !== undefined)
  @IsTargetList()
  hardware?: 'all' | string[];
}

export class CreatePriceAdjustmentDto {
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(CATALOG_LIMITS.adjustmentPercent.min)
  @Max(CATALOG_LIMITS.adjustmentPercent.max)
  percent: number;

  @IsIn(CATALOG_LIMITS.roundTo)
  roundTo: number;

  @IsDefined()
  @IsObject()
  @HasSomeTarget()
  @ValidateNested()
  @Type(() => CatalogTargetsDto)
  targets: CatalogTargetsDto;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
