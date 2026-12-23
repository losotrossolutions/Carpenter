import { furnitureDisplayNames } from '@core/cutLayout';
import type { FurnitureBuilderType, FurnitureModule } from '@core/types';
import type { UsedBy } from './furniture.repository';

export const USED_BY_LIMIT = 20;

/** A furniture item that references a catalog item. */
export type UsedByRef = {
  furnitureId: string;
  projectId: string;
  projectName: string;
};

/** What is needed from each item of the referencing projects to name it. */
export type ProjectFurnitureRef = {
  id: string;
  projectId: string;
  type: string;
  name: string | null;
};

/**
 * Names the referencing items as their project shows them and sorts them by project name and then
 * by age. `projectFurniture` holds every item of those projects, oldest first.
 */
export function buildUsedBy(
  refs: readonly UsedByRef[],
  projectFurniture: readonly ProjectFurnitureRef[],
): UsedBy[] {
  const byProject = new Map<string, FurnitureModule[]>();
  const age = new Map<string, number>();
  projectFurniture.forEach(({ id, projectId, type, name }, index) => {
    age.set(id, index);
    // Only id, type and name are read to build the display names.
    const module = { id, type: type as FurnitureBuilderType, name } as FurnitureModule;
    byProject.set(projectId, [...(byProject.get(projectId) ?? []), module]);
  });

  const names = new Map<string, string>();
  for (const modules of byProject.values()) {
    for (const [id, name] of Object.entries(furnitureDisplayNames(modules))) {
      names.set(id, name);
    }
  }

  return [...refs]
    .sort(
      (a, b) =>
        a.projectName.localeCompare(b.projectName, 'es') ||
        a.projectId.localeCompare(b.projectId) ||
        age.get(a.furnitureId)! - age.get(b.furnitureId)!,
    )
    .slice(0, USED_BY_LIMIT)
    .map(({ projectId, projectName, furnitureId }) => ({
      projectId,
      projectName,
      furnitureId,
      furnitureName: names.get(furnitureId)!,
    }));
}
