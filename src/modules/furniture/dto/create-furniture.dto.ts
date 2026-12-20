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
  ValidateNested,
  ValidationOptions,
} from 'class-validator';

export const FURNITURE_TYPES = ['base_cabinet', 'wall_cabinet', 'tall_cabinet', 'drawer_unit'];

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
}
