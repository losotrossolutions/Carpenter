import { EdgeBanding, Prisma } from '@prisma/client';

export type CreateEdgeBandingData = {
  name: string;
  thickness: number;
  pricePerMeter: Prisma.Decimal | number | string;
  code?: string;
  height?: number;
  color?: string;
  discount?: boolean;
};

export type UpdateEdgeBandingData = {
  name?: string;
  thickness?: number;
  pricePerMeter?: Prisma.Decimal | number | string;
  /** null clears the code. */
  code?: string | null;
  height?: number;
  color?: string;
  discount?: boolean;
};

export abstract class EdgeBandingRepository {
  abstract create(data: CreateEdgeBandingData): Promise<EdgeBanding>;
  abstract findAll(): Promise<EdgeBanding[]>;
  abstract findById(id: string): Promise<EdgeBanding | null>;
  abstract update(id: string, data: UpdateEdgeBandingData): Promise<EdgeBanding>;
  abstract delete(id: string): Promise<void>;
}
