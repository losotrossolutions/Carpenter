import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateIf,
  ValidateNested,
  ValidationOptions,
} from 'class-validator';
import { CONSTRUCTION_LIMITS, EDGE_SIDES } from '@core/types';
import type { EdgeSide } from '@core/types';

export const FURNITURE_TYPES = ['base_cabinet', 'wall_cabinet', 'tall_cabinet', 'drawer_unit'];

const BACK_TYPES = ['none', 'nailed', 'grooved'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Plain object whose values are all material UUIDs. */
function IsUuidRecord(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isUuidRecord',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'object' &&
          value !== null &&
          !Array.isArray(value) &&
          Object.keys(value).length <= 500 &&
          Object.values(value).every((v) => typeof v === 'string' && UUID_RE.test(v)),
        defaultMessage: () => '$property must be an object of material UUIDs',
      },
    },
    options,
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Plain object keyed by panel id (max 500, non-empty keys up to 200 chars) whose values are plain
 * objects with only edge sides as keys and edge banding UUIDs or null as values.
 */
function IsEdgeOverrides(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isEdgeOverrides',
      validator: {
        validate: (value: unknown) =>
          isPlainObject(value) &&
          Object.keys(value).length <= 500 &&
          Object.entries(value).every(
            ([panelId, sides]) =>
              panelId.length > 0 &&
              panelId.length <= 200 &&
              isPlainObject(sides) &&
              Object.entries(sides).every(
                ([side, id]) =>
                  (EDGE_SIDES as readonly string[]).includes(side) &&
                  (id === null || (typeof id === 'string' && UUID_RE.test(id))),
              ),
          ),
        defaultMessage: () =>
          '$property must map panel ids to objects of edge sides with edge banding UUIDs or null',
      },
    },
    options,
  );
}

export class FurnitureSectionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  id: string;

  @IsNumber()
  @IsPositive()
  @Max(10)
  height: number;
}

export class FurnitureCompartmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  id: string;

  @IsNumber()
  @IsPositive()
  @Max(10)
  width: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => FurnitureSectionDto)
  sections: FurnitureSectionDto[];
}

export class FurnitureMaterialOverridesDto {
  @IsObject()
  @IsUuidRecord()
  panels: Record<string, string>;

  @IsObject()
  @IsUuidRecord()
  shelves: Record<string, string>;

  @IsObject()
  @IsUuidRecord()
  compartments: Record<string, string>;
}

export class FurnitureMaterialConfigDto {
  @IsUUID()
  defaultMaterialId: string;

  @IsObject()
  @ValidateNested()
  @Type(() => FurnitureMaterialOverridesDto)
  overrides: FurnitureMaterialOverridesDto;
}

export class FurnitureBackDto {
  @IsIn(BACK_TYPES)
  type: 'none' | 'nailed' | 'grooved';

  @IsNumber()
  @Min(CONSTRUCTION_LIMITS.backThickness.min)
  @Max(CONSTRUCTION_LIMITS.backThickness.max)
  thickness: number;

  @IsOptional()
  @IsUUID()
  materialId?: string;

  @IsNumber()
  @Min(CONSTRUCTION_LIMITS.grooveDepth.min)
  @Max(CONSTRUCTION_LIMITS.grooveDepth.max)
  grooveDepth: number;

  @IsNumber()
  @Min(CONSTRUCTION_LIMITS.grooveOffset.min)
  @Max(CONSTRUCTION_LIMITS.grooveOffset.max)
  grooveOffset: number;
}

export class FurnitureShelvesConstructionDto {
  @IsNumber()
  @Min(CONSTRUCTION_LIMITS.shelfFrontSetback.min)
  @Max(CONSTRUCTION_LIMITS.shelfFrontSetback.max)
  frontSetback: number;

  @IsNumber()
  @Min(CONSTRUCTION_LIMITS.shelfWidthClearance.min)
  @Max(CONSTRUCTION_LIMITS.shelfWidthClearance.max)
  widthClearance: number;
}

export class FurnitureConstructionDto {
  @IsObject()
  @ValidateNested()
  @Type(() => FurnitureBackDto)
  back: FurnitureBackDto;

  @IsObject()
  @ValidateNested()
  @Type(() => FurnitureShelvesConstructionDto)
  shelves: FurnitureShelvesConstructionDto;
}

export class FurnitureEdgeConfigDto {
  /** UUID or null (no edge banding); required. */
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  defaultEdgeBandingId: string | null;

  @IsObject()
  @IsEdgeOverrides()
  overrides: Record<string, Partial<Record<EdgeSide, string | null>>>;
}

export class CreateFurnitureDto {
  @IsUUID()
  id: string;

  @IsUUID()
  projectId: string;

  @IsIn(FURNITURE_TYPES)
  type: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsNumber()
  @IsPositive()
  @Max(10)
  width: number;

  @IsNumber()
  @IsPositive()
  @Max(10)
  height: number;

  @IsNumber()
  @IsPositive()
  @Max(10)
  depth: number;

  @IsNumber()
  @IsPositive()
  @Max(0.1)
  thickness: number;

  @IsBoolean()
  hasBackPanel: boolean;

  @IsNumber()
  @Min(-8)
  @Max(8)
  posX: number;

  @IsNumber()
  @Min(-8)
  @Max(8)
  posZ: number;

  @Matches(/^#[0-9a-fA-F]{6}$/)
  frameColor: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => FurnitureCompartmentDto)
  compartments: FurnitureCompartmentDto[];

  @IsObject()
  @ValidateNested()
  @Type(() => FurnitureMaterialConfigDto)
  materialConfig: FurnitureMaterialConfigDto;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => FurnitureConstructionDto)
  construction?: FurnitureConstructionDto;

  /** Optional only when undefined: null is rejected (400), also in PATCH. */
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => FurnitureEdgeConfigDto)
  edgeConfig?: FurnitureEdgeConfigDto;
}
