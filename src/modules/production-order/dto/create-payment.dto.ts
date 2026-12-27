import { PAYMENT_METHODS, PRODUCTION_LIMITS, type PaymentMethod } from '@core/production';
import { IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { IsCalendarDate } from './is-calendar-date';

export class CreatePaymentDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(PRODUCTION_LIMITS.payment.min)
  @Max(PRODUCTION_LIMITS.payment.max)
  amount: number;

  @IsCalendarDate()
  paidAt: string;

  @IsIn(PAYMENT_METHODS)
  method: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(PRODUCTION_LIMITS.note.max)
  note?: string | null;
}
