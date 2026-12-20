import { useMemo } from 'react';
import { calculateFurnitureCost, type FurnitureCost } from '@core/cost';
import type { FurnitureModule } from '@core/types';
import { selectBoardCatalog } from '@/lib/boardCatalog';
import { useAppStore } from '@/store/useAppStore';

export function useFurnitureCost(module: FurnitureModule): FurnitureCost {
  const catalog = useAppStore(selectBoardCatalog);
  return useMemo(() => calculateFurnitureCost(module, catalog), [module, catalog]);
}
