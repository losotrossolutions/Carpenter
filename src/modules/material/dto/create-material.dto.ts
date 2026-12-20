import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateMaterialDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Min(0)
  @Max(999_999_999.99)
  price: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  code?: string;

  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(1)
  thickness?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(10)
  boardWidth?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(10)
  boardHeight?: number;
}
