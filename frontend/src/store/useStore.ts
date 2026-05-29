export {
  useAppStore as useStore,
  type FurnitureModuleUpdate,
  type FurniturePick,
  type PlacementDraft,
  type WorkspaceMode,
} from '@/store/useAppStore';
export type { FurnitureModule, FurnitureBuilderType } from '@/store/furnitureTypes';
export {
  FURNITURE_TEMPLATES,
  getFurnitureTemplate,
  type FurnitureTemplate,
  type FurniturePaletteCategory,
} from '@/store/furnitureTypes';
