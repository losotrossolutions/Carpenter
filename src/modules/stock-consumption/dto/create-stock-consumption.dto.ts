import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsPositive, IsUUID, ValidateNested } from 'class-validator';

/** A leftover of the cut layout to keep as an offcut; `lengthM` is its size along X. */
export class RemnantToSaveDto {
  @IsUUID()
  materialId!: string;

  @IsNumber()
  @IsPositive()
  lengthM!: number;

  @IsNumber()
  @IsPositive()
  widthM!: number;
}

export class CreateStockConsumptionDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RemnantToSaveDto)
  remnants!: RemnantToSaveDto[];
}
