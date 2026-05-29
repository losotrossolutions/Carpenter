import { IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Max, Min, MaxLength } from 'class-validator';

export class CreateModuleItemDto {
  @IsUUID()
  @IsNotEmpty()
  roomId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  type: string;

  @IsNumber()
  @IsPositive()
  @Min(0.01)
  @Max(1_000_000)
  width: number;

  @IsNumber()
  @IsPositive()
  @Min(0.01)
  @Max(1_000_000)
  height: number;

  @IsNumber()
  @IsPositive()
  @Min(0.01)
  @Max(1_000_000)
  depth: number;

  @IsUUID()
  @IsNotEmpty()
  materialId: string;

  @IsOptional()
  @IsNumber()
  @Min(-1_000_000)
  @Max(1_000_000)
  posX?: number;

  @IsOptional()
  @IsNumber()
  @Min(-1_000_000)
  @Max(1_000_000)
  posZ?: number;
}
