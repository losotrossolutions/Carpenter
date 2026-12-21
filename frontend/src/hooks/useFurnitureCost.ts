import { useMemo } from 'react';
import { calculateFurnitureCost, type FurnitureCost } from '@core/cost';
import type { FurnitureModule } from '@core/types';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import { useAppStore } from '@/store/useAppStore';

export function useFurnitureCost(module: FurnitureModule): FurnitureCost {
  const catalog = useAppStore(selectFurnitureCatalog);
  return useMemo(() => calculateFurnitureCost(module, catalog), [module, catalog]);
}
