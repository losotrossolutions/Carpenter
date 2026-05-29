import { IsNotEmpty, IsNumber, IsPositive, IsUUID, Max, Min } from 'class-validator';

export class CreateRoomDto {
  @IsUUID()
  @IsNotEmpty()
  projectId: string;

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
}
