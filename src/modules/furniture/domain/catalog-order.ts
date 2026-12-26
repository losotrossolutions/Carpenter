import type { Prisma } from '@prisma/client';

/**
 * Catalog order of the API. It matters beyond display: the default material and hardware of a
 * furniture are the first ones that fit, so every reader of the catalog must use it.
 */
export const MATERIAL_ORDER: Prisma.MaterialOrderByWithRelationInput[] = [
  { name: 'asc' },
  { id: 'asc' },
];

export const EDGE_BANDING_ORDER: Prisma.EdgeBandingOrderByWithRelationInput[] = [
  { name: 'asc' },
  { id: 'asc' },
];

export const HARDWARE_ORDER: Prisma.HardwareOrderByWithRelationInput[] = [
  { kind: 'asc' },
  { name: 'asc' },
  { id: 'asc' },
];

export const SUPPLIER_ORDER: Prisma.SupplierOrderByWithRelationInput[] = [
  { name: 'asc' },
  { id: 'asc' },
];
