import { useMemo } from 'react';
import { calculateFurnitureCost, type FurnitureCostResult } from '@/services/costCalculator';
import type { FurnitureModule } from '@/store/furnitureTypes';

export function useFurnitureCost(module: FurnitureModule): FurnitureCostResult {
  return useMemo(() => calculateFurnitureCost(module), [module]);
}
