import type { QuoteDrawingsSetting } from '@core/furnitureDrawing';
import { BusinessProfile } from '@prisma/client';

/** Campos editables del perfil del taller; null borra un texto opcional. */
export type UpdateBusinessProfileData = {
  name?: string;
  taxId?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logoDataUrl?: string | null;
  laborRatePerHour?: number;
  minutesPerPiece?: number;
  minutesPerEdgeMeter?: number;
  minutesPerHardware?: number;
  marginPct?: number;
  vatRate?: number;
  validityDays?: number;
  paymentTerms?: string | null;
  deliveryTerms?: string | null;
  quoteDrawings?: QuoteDrawingsSetting;
};

export abstract class BusinessProfileRepository {
  /** Devuelve la fila única del taller y la crea con los valores por defecto si falta. */
  abstract getOrCreateDefault(): Promise<BusinessProfile>;
  abstract update(data: UpdateBusinessProfileData): Promise<BusinessProfile>;
}
