import { CATALOG_LIMITS } from '@core/catalogLimits';
import { IsEmail, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CreateSupplierDto {
  @IsString()
  @Matches(/\S/, { message: 'name must not be empty' })
  @MaxLength(CATALOG_LIMITS.supplier.name.max)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(CATALOG_LIMITS.supplier.phone.max)
  phone?: string | null;

  @IsOptional()
  @IsEmail()
  @MaxLength(CATALOG_LIMITS.supplier.email.max)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(CATALOG_LIMITS.supplier.notes.max)
  notes?: string | null;
}
