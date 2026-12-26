import { Prisma, Project } from '@prisma/client';

export type CreateProjectData = {
  name: string;
  sawKerfM?: number;
  boardTrimM?: number;
  clientName?: string | null;
  clientPhone?: string | null;
  clientEmail?: string | null;
  clientAddress?: string | null;
  quoteSettings?: Prisma.InputJsonValue;
};
export type UpdateProjectData = Partial<CreateProjectData> & { useStock?: boolean };

export abstract class ProjectRepository {
  abstract create(data: CreateProjectData): Promise<Project>;
  abstract findAll(): Promise<Project[]>;
  abstract findById(id: string): Promise<Project | null>;
  abstract update(id: string, data: UpdateProjectData): Promise<Project>;
  /** Updates only while the project has no consumed stock; `null` if nothing was written. */
  abstract updateUnconsumed(id: string, data: UpdateProjectData): Promise<Project | null>;
  abstract delete(id: string): Promise<void>;
}
