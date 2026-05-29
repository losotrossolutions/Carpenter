import { Project } from '@prisma/client';

export type CreateProjectData = { name: string };
export type UpdateProjectData = { name?: string };

export abstract class ProjectRepository {
  abstract create(data: CreateProjectData): Promise<Project>;
  abstract findAll(): Promise<Project[]>;
  abstract findById(id: string): Promise<Project | null>;
  abstract update(id: string, data: UpdateProjectData): Promise<Project>;
  abstract delete(id: string): Promise<void>;
}
