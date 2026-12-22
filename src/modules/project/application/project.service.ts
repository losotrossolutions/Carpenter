import { Injectable, NotFoundException } from '@nestjs/common';
import { Project } from '@prisma/client';
import { CreateProjectDto } from '../dto/create-project.dto';
import { UpdateProjectDto } from '../dto/update-project.dto';
import { ProjectRepository } from '../domain/project.repository';

@Injectable()
export class ProjectService {
  constructor(private readonly projectRepository: ProjectRepository) {}

  create(dto: CreateProjectDto): Promise<Project> {
    return this.projectRepository.create({
      name: dto.name,
      sawKerfM: dto.sawKerfM,
      boardTrimM: dto.boardTrimM,
    });
  }

  findAll(): Promise<Project[]> {
    return this.projectRepository.findAll();
  }

  async findOne(id: string): Promise<Project> {
    const project = await this.projectRepository.findById(id);
    if (!project) {
      throw new NotFoundException(`Project with id ${id} not found`);
    }
    return project;
  }

  async update(id: string, dto: UpdateProjectDto): Promise<Project> {
    await this.ensureExists(id);
    return this.projectRepository.update(id, dto);
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    await this.projectRepository.delete(id);
  }

  private async ensureExists(id: string): Promise<void> {
    const exists = await this.projectRepository.findById(id);
    if (!exists) {
      throw new NotFoundException(`Project with id ${id} not found`);
    }
  }
}
