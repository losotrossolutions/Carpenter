import { PRODUCTION_LIMITS } from '@core/production';
import { Type } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CreatePaymentDto } from './create-payment.dto';
import { IsCalendarDate } from './is-calendar-date';

export class CreateProductionOrderDto {
  @IsUUID()
  issuedQuoteId: string;

  @IsCalendarDate()
  dueDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(PRODUCTION_LIMITS.note.max)
  note?: string | null;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CreatePaymentDto)
  deposit?: CreatePaymentDto | null;
}
