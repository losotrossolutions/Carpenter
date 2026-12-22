import { Project } from '@prisma/client';

export type CreateProjectData = { name: string; sawKerfM?: number; boardTrimM?: number };
export type UpdateProjectData = { name?: string; sawKerfM?: number; boardTrimM?: number };

export abstract class ProjectRepository {
  abstract create(data: CreateProjectData): Promise<Project>;
  abstract findAll(): Promise<Project[]>;
  abstract findById(id: string): Promise<Project | null>;
  abstract update(id: string, data: UpdateProjectData): Promise<Project>;
  abstract delete(id: string): Promise<void>;
}
