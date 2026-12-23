import { Furniture, Prisma } from '@prisma/client';

export type CreateFurnitureData = {
  id: string;
  projectId: string;
  type: string;
  name?: string;
  width: number;
  height: number;
  depth: number;
  thickness: number;
  hasBackPanel: boolean;
  posX: number;
  posZ: number;
  frameColor: string;
  compartments: Prisma.InputJsonValue;
  materialConfig: Prisma.InputJsonValue;
  construction: Prisma.InputJsonValue;
  /** Optional: when omitted the column default (no edge banding) applies. */
  edgeConfig?: Prisma.InputJsonValue;
  /** Optional: when omitted the column default (no fronts) applies. */
  fronts?: Prisma.InputJsonValue;
  /** Optional: when omitted the column default (no hardware chosen) applies. */
  hardwareConfig?: Prisma.InputJsonValue;
  /** Optional: when omitted the column is untouched; null = estimated minutes. */
  laborMinutesOverride?: number | null;
  /** Shape of the Json columns: 4 = with hardwareConfig. */
  schemaVersion?: number;
};

export type UpdateFurnitureData = Partial<Omit<CreateFurnitureData, 'id' | 'projectId'>>;

/** A furniture item that uses a catalog item. */
export type UsedBy = {
  projectId: string;
  projectName: string;
  furnitureId: string;
  /** Its own name or, without one, the name of its template. */
  furnitureName: string;
};

export abstract class FurnitureRepository {
  abstract create(data: CreateFurnitureData): Promise<Furniture>;
  abstract findAllByProject(projectId: string): Promise<Furniture[]>;
  abstract findById(id: string): Promise<Furniture | null>;
  abstract update(id: string, data: UpdateFurnitureData): Promise<Furniture>;
  abstract delete(id: string): Promise<void>;
  /** Number of furniture items whose materialConfig or back panel references the material. */
  abstract countReferencingMaterial(materialId: string): Promise<number>;
  /** Number of furniture items whose edgeConfig references the edge banding. */
  abstract countReferencingEdgeBanding(edgeBandingId: string): Promise<number>;
  /**
   * Number of furniture items whose hardwareConfig uses the hardware: by hingeId or handleId,
   * or, for a slide, by its family.
   */
  abstract countReferencingHardware(hardware: {
    id: string;
    kind: string;
    family: string | null;
  }): Promise<number>;
  /** The items counted by countReferencingMaterial, by project and age (at most 20). */
  abstract findReferencingMaterial(materialId: string): Promise<UsedBy[]>;
  /** The items counted by countReferencingEdgeBanding, by project and age (at most 20). */
  abstract findReferencingEdgeBanding(edgeBandingId: string): Promise<UsedBy[]>;
  /** The items counted by countReferencingHardware, by project and age (at most 20). */
  abstract findReferencingHardware(hardware: {
    id: string;
    kind: string;
    family: string | null;
  }): Promise<UsedBy[]>;
}
