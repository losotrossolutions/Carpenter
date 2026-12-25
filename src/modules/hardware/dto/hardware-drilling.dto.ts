import { CATALOG_LIMITS } from '@core/catalogLimits';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNumber,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const { diameterM, depthM, distanceM, maxHoles } = CATALOG_LIMITS.drilling;

/** Optional measure within limits; unlike IsOptional, a null is rejected. */
function Measure({ min, max }: { min: number; max: number }): PropertyDecorator {
  return (target, key) => {
    ValidateIf((_, value) => value !== undefined)(target, key);
    IsNumber()(target, key as string);
    Min(min)(target, key as string);
    Max(max)(target, key as string);
  };
}

/**
 * Drilling measures (m) of a hinge or a slide. Which fields each kind admits, and the holes against
 * the slide length, are checked in HardwareService.
 */
export class HardwareDrillingDto {
  /** Hinges only. */
  @Measure(diameterM)
  cupDiameterM?: number;

  @Measure(depthM)
  cupDepthM?: number;

  @Measure(distanceM)
  cupEdgeDistanceM?: number;

  @Measure(distanceM)
  endOffsetM?: number;

  @Measure(distanceM)
  plateSetbackM?: number;

  @Measure(distanceM)
  plateHoleSpacingM?: number;

  @Measure(diameterM)
  plateHoleDiameterM?: number;

  @Measure(depthM)
  plateHoleDepthM?: number;

  /** Slides only. */
  @Measure(distanceM)
  axisHeightM?: number;

  /** Distances from the front edge; bounded by the slide length, not by the distance limit. */
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(maxHoles)
  @Type(() => Number)
  @IsNumber({}, { each: true })
  @Min(distanceM.min, { each: true })
  @Max(CATALOG_LIMITS.slideLengthM.max, { each: true })
  holesFromFrontM?: number[] | null;

  @Measure(diameterM)
  holeDiameterM?: number;

  @Measure(depthM)
  holeDepthM?: number;
}
