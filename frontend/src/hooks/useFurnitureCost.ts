import { useMemo } from 'react';
import { calculateFurnitureCost, type FurnitureCostResult } from '@/services/costCalculator';
import type { FurnitureModule } from '@core/types';
import { selectBoardCatalog } from '@/lib/boardCatalog';
import { useAppStore } from '@/store/useAppStore';

export function useFurnitureCost(module: FurnitureModule): FurnitureCostResult {
  const catalog = useAppStore(selectBoardCatalog);
  return useMemo(() => calculateFurnitureCost(module, catalog), [module, catalog]);
}
