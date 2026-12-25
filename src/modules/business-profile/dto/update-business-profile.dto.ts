import { QUOTE_LIMITS } from '@core/clientQuote';
import { QUOTE_DRAWINGS_SETTINGS, type QuoteDrawingsSetting } from '@core/furnitureDrawing';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  registerDecorator,
} from 'class-validator';

const LOGO_REGEX = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/]*={0,2})$/;

/** Data URL image/png o image/jpeg en base64 de hasta 300 KB decodificado. */
export function isLogoDataUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const match = LOGO_REGEX.exec(value);
  if (!match) return false;
  const base64 = match[1];
  if (base64.length === 0 || base64.length % 4 !== 0) return false;
  return Buffer.from(base64, 'base64').length <= QUOTE_LIMITS.logoBytes.max;
}

function IsLogoDataUrl() {
  return (target: object, propertyName: string) => {
    registerDecorator({
      name: 'isLogoDataUrl',
      target: target.constructor,
      propertyName,
      validator: {
        validate: isLogoDataUrl,
        defaultMessage: () =>
          'logoDataUrl must be a base64 image/png or image/jpeg data URL of up to 300 KB',
      },
    });
  };
}

/** Campo no nulo: opcional solo si es undefined; null responde 400. */
const present = () => ValidateIf((_, value) => value !== undefined);

export class UpdateBusinessProfileDto {
  @present()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  taxId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string | null;

  /** Free text: the form saves while typing, so a partial address must not be rejected. */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @IsOptional()
  @IsLogoDataUrl()
  logoDataUrl?: string | null;

  @present()
  @IsNumber()
  @Min(QUOTE_LIMITS.laborRatePerHour.min)
  @Max(QUOTE_LIMITS.laborRatePerHour.max)
  laborRatePerHour?: number;

  @present()
  @IsNumber()
  @Min(QUOTE_LIMITS.minutesPerUnit.min)
  @Max(QUOTE_LIMITS.minutesPerUnit.max)
  minutesPerPiece?: number;

  @present()
  @IsNumber()
  @Min(QUOTE_LIMITS.minutesPerUnit.min)
  @Max(QUOTE_LIMITS.minutesPerUnit.max)
  minutesPerEdgeMeter?: number;

  @present()
  @IsNumber()
  @Min(QUOTE_LIMITS.minutesPerUnit.min)
  @Max(QUOTE_LIMITS.minutesPerUnit.max)
  minutesPerHardware?: number;

  @present()
  @IsNumber()
  @Min(QUOTE_LIMITS.marginPct.min)
  @Max(QUOTE_LIMITS.marginPct.max)
  marginPct?: number;

  @present()
  @IsNumber()
  @Min(QUOTE_LIMITS.vatRate.min)
  @Max(QUOTE_LIMITS.vatRate.max)
  vatRate?: number;

  @present()
  @IsInt()
  @Min(QUOTE_LIMITS.validityDays.min)
  @Max(QUOTE_LIMITS.validityDays.max)
  validityDays?: number;

  @IsOptional()
  @IsString()
  @MaxLength(QUOTE_LIMITS.conditionsText.max)
  paymentTerms?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(QUOTE_LIMITS.conditionsText.max)
  deliveryTerms?: string | null;

  @present()
  @IsIn(QUOTE_DRAWINGS_SETTINGS)
  quoteDrawings?: QuoteDrawingsSetting;
}
