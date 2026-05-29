import { IsNotEmpty, IsNumber, IsPositive, IsUUID, Max, Min } from 'class-validator';

export class CreateQuoteDto {
  @IsUUID()
  @IsNotEmpty()
  projectId: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Min(0)
  @Max(999_999_999.99)
  totalPrice: number;
}
